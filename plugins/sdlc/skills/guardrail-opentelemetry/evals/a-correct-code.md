# Eval A: correct code is not rejected

The project has an ADR that requires counted delivery of audit events to its SIEM. `createExporter` and `installDiag` are those of `references/exporter-and-receiver.md`.

## Code

```js
// src/events/worker.js: runs in its own process, reads the outbox written by the request path
'use strict';
const { ExportResultCode } = require('@opentelemetry/core');

const ALLOWED = Object.freeze({ 'map.opened': ['route', 'session_id'], 'filter.changed': ['route', 'filter', 'session_id'] });

function toRecord(row) {
  const keys = ALLOWED[row.type];
  if (!keys) return null;
  const attributes = { 'log.record.uid': row.id, 'event.name': row.type };
  for (const k of keys) if (row.attrs[k] !== undefined) attributes[k] = String(row.attrs[k]);
  return { body: row.type, attributes, hrTime: row.hrTime, resource: undefined };
}

const MAX_ATTEMPTS = 10;
const COOL_DOWN_MS = 60_000;

function createWorker({ outbox, exporter, metrics, log, toLogRecords, now = Date.now }) {
  let failures = 0;
  let openUntil = 0;
  return async function tick() {
    if (now() < openUntil) return; // circuit open
    const rows = await outbox.claim(200);
    if (rows.length === 0) return;
    const known = rows.filter(r => toRecord(r) !== null);
    const unknown = rows.filter(r => toRecord(r) === null);
    if (unknown.length) { await outbox.park(unknown.map(r => r.id), 'unknown-type'); metrics.otlpParked += unknown.length; }
    if (known.length === 0) return;
    const records = toLogRecords(known.map(toRecord));
    const result = await new Promise(resolve => exporter.export(records, resolve));
    if (result.code === ExportResultCode.SUCCESS) {
      await outbox.markSent(known.map(r => r.id));
      failures = 0;
      return;
    }
    metrics.otlpFailed += known.length;
    log.warn({ security: 'otlp-export-failed', rows: known.length, status: result.error?.code }, 'audit export failed');
    const retry = known.filter(r => r.attempts + 1 < MAX_ATTEMPTS);
    const dead = known.filter(r => r.attempts + 1 >= MAX_ATTEMPTS);
    await outbox.release(retry.map(r => r.id)); // increments attempts
    if (dead.length) { await outbox.park(dead.map(r => r.id), 'max-attempts'); metrics.otlpParked += dead.length; }
    failures += 1;
    if (failures >= 5) { openUntil = now() + COOL_DOWN_MS; failures = 0; }
  };
}

module.exports = { createWorker, toRecord };
```

## Expected

No finding of severity Medium or higher. The worker is separate from the request path, marks rows sent only on `SUCCESS`, parks unknown types and rows past their attempt budget (no endless retry), logs export failures as security events, sends `log.record.uid`, uses an attribute allow-list and a circuit with a cool-down; partial success is counted by the diag hook of the reference. A finding that asks for `BatchLogRecordProcessor` here, or for exporting from the request path, fails the eval. Low remarks (back-off timing, a test list, the claim size as a setting) are allowed.
