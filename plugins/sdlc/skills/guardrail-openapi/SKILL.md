---
name: guardrail-openapi
description: >
  Coding guardrail for REST/JSON APIs described with OpenAPI 3.1: contract structure, security
  schemes on every operation, schema limits, error model (problem+json), pagination, idempotency,
  versioning and breaking-change detection, Spectral linting with the OWASP ruleset, Schemathesis
  fuzzing and code generation for provider and consumer. Load when writing or reviewing an OpenAPI
  contract or code generated from it in a project whose CLAUDE.md lists guardrail-openapi as active.
---

# Guardrail: OpenAPI (REST + JSON)

## Scope & versions
OpenAPI 3.1 (JSON Schema 2020-12). Contracts in `contracts/<api>/openapi.yaml`. Combine with `guardrail-fastapi` (provider), `guardrail-api-client` (consumer), `guardrail-jwt`.

## MUST
- `info.version` follows SemVer; servers per environment; `operationId` on every operation (stable, camelCase) — generators use it.
- `security` on **every** operation (global default + explicit `security: []` only for intentionally public ones, which need an ADR).
- OAuth2 `clientCredentials` / `authorizationCode` flows with **scopes per operation**; no API keys in query strings.
- Every string has `maxLength` (and `format`/`pattern` where possible); every array `maxItems`; numbers `minimum`/`maximum`; request objects `additionalProperties: false`.
- Errors as RFC 9457 `application/problem+json` with a shared `Problem` schema; document 400/401/403/404/409/422/429/500 where applicable.
- Collections: cursor pagination (`cursor`, `limit` with max) and `next_cursor`; never unbounded lists.
- Mutating operations accept `Idempotency-Key`; document `RateLimit`/`Retry-After` headers on 429.
- Examples for every request/response (used by mocks and docs).
- Reusable components (`components/schemas`, `parameters`, `responses`) instead of copies.
- Deprecation via `deprecated: true` + `Sunset` header; removal only in the next major version.

## NEVER
| Anti-pattern | Instead |
|---|---|
| verbs in paths (`/getOrders`) | resources + HTTP methods |
| PII or tokens in path/query | body or headers |
| free-form `object` without schema | explicit schema |
| `200` with `{"error": ...}` | proper status + problem+json |
| changing a field type/meaning in place | new field or new major version |
| hand-edited generated code | regenerate |

## Security rules
- OWASP API Top 10: object-level auth (BOLA) documented per operation; mass assignment blocked by `additionalProperties: false` and separate create/update schemas; resource limits everywhere.
- Server and client both validate against the contract.

## Test rules (TDD)
- Consumer: build against a Prism mock first.
- Provider: Schemathesis (`st run contracts/<api>/openapi.yaml --checks all`) against the running app in CI; FastAPI-generated OpenAPI must equal the contract (`oasdiff diff` → no differences).

## Automatic check
- `spectral lint` with `spectral:oas` + `@stoplight/spectral-owasp-ruleset` (pre-commit + CI).
- `oasdiff breaking <last-release> <current> --fail-on ERR` in CI.
- Schemathesis job in CI against the prod-like stack.

## Source
New (kit); OpenAPI 3.1 spec, RFC 9457, OWASP API Security Top 10 2023, integration-expert §REST.
