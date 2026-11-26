# Exporter, partial-success hook and mock receiver

## Exporter from validated settings

```js
const { OTLPLogExporter } = require('@opentelemetry/exporter-logs-otlp-http');
const { diag, DiagLogLevel } = require('@opentelemetry/api');

const LOCAL = new Set(['127.0.0.1', '::1', 'localhost']);

function assertNoImplicitOtlpEnv(env) {
  const found = Object.keys(env).filter(k => k.startsWith('OTEL_EXPORTER_OTLP_'));
  if (found.length) throw new Error(`refusing implicit OTLP settings: ${found.join(', ')}`);
}

function createExporter(cfg, env = process.env) {
  assertNoImplicitOtlpEnv(env);
  const url = new URL(cfg.endpoint);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.has(url.hostname))) {
    throw new Error('OTLP endpoint must be https or a local host');
  }
  return new OTLPLogExporter({
    url: url.href,
    headers: cfg.headers, // parsed from the headers file by the settings module
    timeoutMillis: 5000,
    concurrencyLimit: 2,
    httpAgentOptions: cfg.ca ? { ca: cfg.ca, rejectUnauthorized: true } : { rejectUnauthorized: true },
  });
}
```

## Partial-success hook

The SDK reports a partially rejected batch as `SUCCESS` and passes the details to `diag.warn("Received Partial Success response:", …)`. A diag logger counts it without logging the body:

```js
function installDiag(level, metrics, log) {
  diag.setLogger({
    error: msg => log.error({ otlp: String(msg).slice(0, 80) }, 'otlp export error'),
    warn: msg => {
      if (String(msg).startsWith('Received Partial Success response')) metrics.otlpPartial += 1;
      else log.warn({ otlp: String(msg).slice(0, 80) }, 'otlp warning');
    },
    info: () => {}, debug: () => {}, verbose: () => {},
  }, { logLevel: level === 'error' ? DiagLogLevel.ERROR : DiagLogLevel.WARN });
}
```

The hook matches a message text, so a test pins it against the installed SDK version and fails on a bump that changes it.

## Mock OTLP receiver for tests

```js
const http = require('node:http');

function startMockReceiver(script) { // script: array of { status, body, headers }
  const received = [];
  const server = http.createServer((req, res) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 1_000_000) req.destroy(); else chunks.push(c); });
    req.on('end', () => {
      received.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
      const step = script[Math.min(received.length - 1, script.length - 1)];
      res.writeHead(step.status, { 'content-type': 'application/json', ...step.headers });
      res.end(JSON.stringify(step.body ?? {}));
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () =>
    resolve({ url: `http://127.0.0.1:${server.address().port}/v1/logs`, received, close: () => server.close() })));
}
```

Examples: `{ status: 200, body: { partialSuccess: { rejectedLogRecords: 2, errorMessage: 'x' } } }`, `{ status: 429, headers: { 'retry-after': '2' } }`, `{ status: 302, headers: { location: 'http://127.0.0.1:1/' } }`.
