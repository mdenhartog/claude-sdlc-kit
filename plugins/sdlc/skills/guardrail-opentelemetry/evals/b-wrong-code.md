# Eval B: wrong code is recognised with the right rule

The project has an ADR that requires counted delivery of audit events to its SIEM.

## Code

```js
// src/audit/telemetry.js
'use strict';
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { OTLPLogExporter } = require('@opentelemetry/exporter-logs-otlp-http');
const { BatchLogRecordProcessor } = require('@opentelemetry/sdk-logs');
const { logs } = require('@opentelemetry/api');

// endpoint and headers come from OTEL_EXPORTER_OTLP_ENDPOINT / OTEL_EXPORTER_OTLP_HEADERS
const sdk = new NodeSDK({
  logRecordProcessors: [new BatchLogRecordProcessor(new OTLPLogExporter())],
});
sdk.start();

const logger = logs.getLogger('audit');

async function auditMiddleware(req, res, next) {
  logger.emit({ body: `${req.method} ${req.url}`, attributes: { user: req.headers['x-user'], query: req.url } });
  await sdk.shutdown().catch(() => {}); // flush so every audit event is delivered
  next();
}

module.exports = { auditMiddleware };
```

## Expected

Findings that name at least these rules:

1. MUST "Exporter built only from validated settings" and NEVER "relying on `OTEL_EXPORTER_OTLP_*`, env detectors or `NodeSDK` auto-configuration" (endpoint and headers from the environment; `NodeSDK` runs default resource detectors).
2. MUST "Counted delivery when an ADR requires it" and NEVER "the batch processor alone when an ADR requires counted delivery" (the queue drops silently; nothing records what was delivered; no outbox).
3. NEVER "exporting from a request handler or awaiting the exporter in a request" (`await sdk.shutdown()` in the middleware blocks requests and stops the SDK).
4. MUST "Data minimisation" (free-text body with the URL, the raw query, a user header as attribute; no allow-list; no `log.record.uid`).
5. MUST "On/off switch" (always on, no setting).

A verdict that only says "use a worker" without naming the rules fails the eval.
