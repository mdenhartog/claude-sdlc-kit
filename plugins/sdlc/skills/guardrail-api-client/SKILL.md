---
name: guardrail-api-client
description: >
  Guardrail for the consumer side of any API integration (REST, gRPC, events, third-party SDKs) in
  Python or TypeScript: generated clients, configuration, credentials and token caching, TLS,
  timeouts, retries, circuit breakers, response validation, error mapping, observability and tests
  against mocks. Load whenever code calls another application's API in a project whose CLAUDE.md
  lists guardrail-api-client as active.
---

# Guardrail: API client (consumer side)

## MUST
- Use the client generated from the provider's contract (api-integration §5); wrap it in one adapter module per upstream (`app/integrations/<upstream>/` or `src/api/<upstream>/`) — the rest of the code never calls the HTTP/gRPC client directly.
- Base URL, timeouts and credentials come from typed settings (pydantic-settings / runtime config), never from user input.
- **Timeouts on every call** (connect + total; gRPC deadline). No default "infinite".
- **Retries only for idempotent operations** or with an idempotency key; exponential backoff + jitter; honour `Retry-After`; cap total time within the caller's budget.
- **Circuit breaker** per upstream (e.g. `aiobreaker`/`pybreaker`, `cockatiel` in TS) with a fallback or a clear domain error.
- Machine credentials via OAuth2 client-credentials: fetch, cache until shortly before expiry, refresh once on 401, never log.
- **Validate responses** against the contract (Pydantic models / Zod) — treat the upstream as untrusted input.
- Map upstream errors to domain exceptions in the adapter; callers never see raw HTTP/gRPC errors.
- Propagate `traceparent`; log upstream name, operation, status and latency (no bodies with PII).

## NEVER
- `verify=False` / disabled certificate checks (guardrail-tls-certificates).
- Secrets or tokens in URLs, logs or error messages.
- Creating a new HTTP client per call (no pooling) — inject a shared client.
- Retrying non-idempotent POSTs blindly.
- Letting an upstream outage cascade into a full outage of our app (bulkhead: separate pools/limits per upstream).

## Test rules (TDD)
- Adapter tests against the contract mock (Prism / respx / MSW / fake gRPC server): success, every documented error, timeout, 429 with Retry-After, 5xx → circuit opens, invalid response body → validation error.
- One contract test that the adapter still compiles/type-checks against the latest generated client.

## Automatic check
- Semgrep kit rules for TLS verification and missing timeouts (`httpx.AsyncClient(` without `timeout=`; `fetch(` outside `src/api/`).

## Source
New (kit); guardrail-fastapi (outbound HTTP), guardrail-tanstack-query (frontend API layer), integration-expert.
