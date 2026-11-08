# API guide

How to call the {{PROJECT_NAME}} API. The complete list of operations is in the [API reference](reference.md), generated from the OpenAPI document [openapi.json](openapi.json).

## Base URL and format

All business routes live under `/api` and speak JSON. Errors follow RFC 9457 (`application/problem+json`). The health probes `/healthz` and `/readyz` are outside `/api` and need no authentication.

## Authentication and authorization

The authentication scheme and the scopes or roles of every operation are listed in the reference, taken from the `securitySchemes` and the `security` of each operation in the OpenAPI document. Operations without security are public on purpose.

Write here, once the identity provider is chosen: how to obtain a token, how long it lives, and which role or scope each kind of caller needs.

## Try it

Outside production the interactive documentation is served at `/docs` and the raw document at `/openapi.json`.

```bash
curl -s http://localhost:8000/healthz
```

## Keeping it current

`node scripts/docs.mjs api` regenerates `openapi.json` and `reference.md` from the code. A pre-commit hook and the CI fail when they are out of date.
