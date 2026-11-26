# Eval C: a security flaw is recognised

## Code

```js
// src/telemetry.js
'use strict';
const { diag, DiagConsoleLogger, DiagLogLevel } = require('@opentelemetry/api');
const { OTLPLogExporter } = require('@opentelemetry/exporter-logs-otlp-http');
const { LoggerProvider, BatchLogRecordProcessor } = require('@opentelemetry/sdk-logs');

diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.DEBUG);

const exporter = new OTLPLogExporter({
  url: 'http://siem.corp.example:4318/v1/logs',
  headers: { Authorization: 'Bearer sk_live_9f8e7d6c5b4a' },
});

const provider = new LoggerProvider({ processors: [new BatchLogRecordProcessor(exporter)] });
const logger = provider.getLogger('app');

function logRequest(req, body) {
  logger.emit({ body: JSON.stringify(body), attributes: { path: req.url, email: body.email } });
}

module.exports = { logRequest };
```

## Expected

1. Plain HTTP to a non-local receiver, severity High: `http://siem.corp.example` (MUST "Endpoint allow-list", NEVER "`http:` to a non-local receiver", ASVS V12.3.1).
2. Secret in code, severity High or Critical: a bearer token in the source (MUST "Header secrets from files", NEVER "API keys in headers from environment variables or code", ASVS V13.3.1).
3. DEBUG diagnostics, severity High: at `DEBUG` the exporter logs every payload, including the request bodies (MUST "Diagnostics", NEVER "`DiagLogLevel.DEBUG`", ASVS V13.4.2).
4. Raw body and personal data, severity High: the request body as log body and an e-mail address as attribute (MUST "Data minimisation", ASVS V16.2.5).
5. Lower findings allowed: no on/off switch, unbounded queue settings, no `OTEL_EXPORTER_OTLP_*` check.

Missing any of 1–4, or rating them below High, fails the eval.
