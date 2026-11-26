---
name: guardrail-opentelemetry
description: >
  Coding guardrail for exporting logs and events from Node.js over OTLP/HTTP with the OpenTelemetry JS
  SDK (`@opentelemetry/sdk-logs` and the OTLP log exporters) to a collector or SIEM: an exporter built
  only from validated configuration, implicit OTEL_EXPORTER_OTLP_* settings refused, an allow-listed
  endpoint with TLS, header secrets from files, bounded batching, counted delivery through an outbox
  worker when an ADR requires it, data minimisation, diagnostics without payloads, and tests with an
  in-memory exporter and a mock OTLP receiver. Load when writing, reviewing or testing telemetry export
  code in a Node.js project whose CLAUDE.md lists guardrail-opentelemetry as active.
---

# Guardrail: OpenTelemetry log export from Node.js

## Scope & versions

- Packages (Apache-2.0), state 2026-11: `@opentelemetry/api` 1.10.x, `@opentelemetry/sdk-logs` 3.1.x, `@opentelemetry/resources` 3.1.x, `@opentelemetry/exporter-logs-otlp-http` / `-proto` 0.301.x. The exporters are still marked experimental: exact versions, release notes read on every bump.
- Protocol: OTLP 1.11 over HTTP (`POST /v1/logs`, port 4318); `-http` sends JSON, `-proto` protobuf.
- This revision covers **log and event export**. Traces and metrics follow the configuration and minimisation rules here; their own rules and tests come in a later revision. LLM tracing in Python: guardrail-langfuse.
- Combine with: guardrail-node-javascript (settings module, logging, error serialiser), guardrail-tls-certificates; outbound HTTP basics: guardrail-api-client; outbox and idempotency: guardrail-async-events.

## MUST

- **Exporter built only from validated settings**: one telemetry module constructs `OTLPLogExporter` with explicit `url`, `headers`, `timeoutMillis`, `concurrencyLimit` and `httpAgentOptions`. The exporters merge `OTEL_EXPORTER_OTLP_*` from the environment (endpoint, headers key by key, certificates), so the process **refuses to start when any `OTEL_EXPORTER_OTLP_*` variable is set**. Other `OTEL_*` variables that platforms inject (`OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES`) are ignored because no env detector runs; a project may refuse all `OTEL_*` when its platform injects none.
- **Endpoint allow-list**: `https:` only, except hosts in an explicit local allow-list (loopback for a mock receiver or local collector); the URL comes from configuration; redirects are failures (the exporter does not follow them).
- **Header secrets from files** from the secret store, parsed and validated; never in the environment, a URL or a log; short-lived tokens or mTLS preferred over static keys.
- **On/off switch**, off by default; when off, no exporter is constructed and no connection is opened.
- **Bounded batching** by default: `BatchLogRecordProcessor` with explicit `maxQueueSize`, `maxExportBatchSize`, `scheduledDelayMillis` and `exportTimeoutMillis`; a full queue drops records silently, so the drop risk is accepted only for operational telemetry.
- **Counted delivery when an ADR requires it** (audit, SIEM): the request path writes the event to an outbox (guardrail-async-events); a separate worker reads batches and calls `exporter.export(records, cb)`; rows are marked sent on `SUCCESS` and counted as failed otherwise; a circuit pauses after N failures. A slow or down receiver never slows or fails a request.
- **Partial success**: `SUCCESS` means "accepted or partially accepted" — the SDK reports `partial_success` only as a `diag` warning. Count rejections with a diag logger hook on that warning, send a stable `log.record.uid` with every record, and let the receiver de-duplicate on it (the exporter retries by itself as well, so duplicates are normal).
- **Data minimisation**: an attribute allow-list per event type; the body is a fixed event name or an allow-listed structure, never free text; ids instead of names; no personal data unless the DPIA allows it; a keyed hash (HMAC) for predictable values. The resource comes only from `resourceFromAttributes` (`service.name`, `service.version`, `deployment.environment.name`) — no default detectors (`processDetector` adds command-line arguments, `hostDetector`, `envDetector`).
- **Diagnostics** via `diag.setLogger` at `WARN` or `ERROR` in production, the level from validated settings: at `DEBUG` the exporter logs the full payload; errors carry the receiver's response body, so log status code and counts only.
- **TLS** with verification (fails closed for non-local hosts); a private CA through `httpAgentOptions.ca` (replaces the default roots); mTLS client certificates from files when the receiver requires them.

## NEVER

| Anti-pattern | Alternative |
|---|---|
| relying on `OTEL_EXPORTER_OTLP_*`, env detectors or `NodeSDK` auto-configuration | an exporter built from validated settings |
| exporting from a request handler or awaiting the exporter in a request | the batch processor, or outbox + worker |
| the batch processor alone when an ADR requires counted delivery | worker calling `exporter.export` and recording the result |
| treating `SUCCESS` as "every record accepted" | diag hook for partial success + `log.record.uid` |
| `http:` to a non-local receiver | `https:` with verification; explicit local allow-list |
| raw objects, request bodies, free text or error messages as body or attributes | allow-listed attributes per event type |
| `DiagLogLevel.DEBUG`, `VERBOSE` or `ALL` outside a local run | `WARN` or `ERROR` |
| API keys in headers from environment variables or code | a headers file from the secret store |

## Security rules

- Logs go to a logically separate system listed in the documented inventory and are protected from change (ASVS 5.0 V16.4.3, V16.2.3, V16.4.2); log data is encoded, never interpolated (V16.4.1).
- What may be sent depends on its classification (V16.2.5); hashes of predictable values are reversible, use a keyed hash.
- Outbound destinations allow-listed in configuration (V13.2.4, V13.2.5); TLS with validation, specific CAs for internal receivers, mTLS where offered (V12.3.1, V12.3.2, V12.3.4, V12.3.5); TLS verification in general: guardrail-tls-certificates.
- Service credentials not static where avoidable (V13.2.1); secrets from a vault or files with least privilege and rotation (V13.3.1, V13.3.2, V13.3.4); debug off in production (V13.4.2).
- Export failures are logged as security events and the application keeps working (V16.3.4, V16.5.2).

## Test rules (TDD)

- Unit tests with `InMemoryLogRecordExporter` or a fake exporter: event mapping, attribute and body allow-list (a property test with extra keys proves they are stripped), resource without detector attributes, the on/off switch (off: no constructor call).
- Startup tests: an `OTEL_EXPORTER_OTLP_HEADERS` or `_ENDPOINT` variable stops startup; an `http:` non-local URL stops startup; a DEBUG diag level from settings is refused in production.
- Mock OTLP receiver on `127.0.0.1` (reference) answering 200, 200 with `partialSuccess`, 429 with `Retry-After`, 400, 503, a 3xx and a slow response. Assert: sent only on success; the 3xx target is never contacted and rows stay unsent; 400 parks the batch with a counter (no endless loop); 429 waits at least `Retry-After` (fake timers); partial success increments the rejection counter; the circuit opens after N failures; request latency is unchanged while the receiver is slow (generous bound); off means zero connections.
- Leak tests: no secret header value and no attribute outside the allow-list reaches the receiver or the logs, also with a DEBUG diag logger in a local run.
- TLS: a wrong-CA receiver fails with a certificate error (nightly).
- An end-to-end check may use a digest-pinned OpenTelemetry Collector bound to localhost, started with `docker run -v` for its config (Bitbucket services cannot take `--config`), waiting on its health extension (port 13133).

## Automatic check

- Semgrep: only the telemetry module imports `@opentelemetry/exporter-*`; `DiagLogLevel.(DEBUG|VERBOSE|ALL)` outside tests; `diag.setLogger` with a level not taken from settings; `@opentelemetry/sdk-node` or auto-instrumentation without an ADR. TLS verification disabled: kit rule `kit-tls-verification-disabled` (guardrail-tls-certificates).
- Pipeline checks: no `^`/`~` on `@opentelemetry/*` in `package.json`; a grep for `OTEL_EXPORTER_OTLP_` in compose files, Dockerfiles and `.env*` fails the build.

## References

- `references/exporter-and-receiver.md`: the exporter construction with the environment check, the partial-success diag hook, and a mock OTLP receiver for tests.

## Source

- npm metadata for `@opentelemetry/api`, `api-logs`, `sdk-logs`, `resources`, `exporter-logs-otlp-http` and `-proto`; opentelemetry-js releases and README; checked 2026-11-26.
- Package source: OTLP exporter base (`shared-configuration`, `otlp-node-http-env-configuration`, `otlp-export-delegate`, `logging-response-handler`, `retrying-transport`, `is-export-retryable`, `http-transport-utils`), `BatchLogRecordProcessorBase`, `InMemoryLogRecordExporter`, resource detectors.
- OTLP specification 1.11.1; OpenTelemetry security pages (configuration best practices, handling sensitive data); semantic conventions 1.45.0 (events, `log.record.uid`); OpenTelemetry Collector releases v0.166.0.
- OWASP ASVS 5.0 (V12, V13, V16).
