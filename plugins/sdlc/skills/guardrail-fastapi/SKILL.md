---
name: guardrail-fastapi
description: >
  Coding guardrail for FastAPI backends: app factory and lifespan, router discovery, service layer,
  dependency injection, authorization per route, error mapping, pagination, idempotency,
  rate limiting and outbound HTTP clients. Load when creating, reviewing or testing FastAPI
  endpoints or services in a project whose CLAUDE.md lists guardrail-fastapi as active.
---

# Guardrail: FastAPI

## Scope & versions
FastAPI + uvicorn[standard] + slowapi (+ httpx for outbound calls and tests), always the latest stable version. Combine with guardrail-python, guardrail-pydantic, guardrail-sqlalchemy-alembic.

## Structure (layer-based)
```
app/main.py          # app factory + discover_routers(); business routes under /api
app/config.py        # pydantic-settings
app/dependencies.py  # shared Depends: db, auth, http client
app/routers/{domain}.py
app/services/{domain}_service.py
app/schemas/{domain}.py
app/models/{domain}.py
app/core/{exceptions,security,logging,constants}.py
```

## MUST
- Route handlers and services are `async def`; services hold business logic, routers only translate HTTP ↔ domain.
- Services raise domain exceptions; exception handlers map them to HTTP status + structured detail (see `references/patterns.md`).
- Dependency injection via `Depends` for services, db session, auth and `httpx.AsyncClient` (never create inline).
- **Every route has an explicit authZ dependency** (`Depends(require_role(...))` or `Depends(public)`); without it the route inventory test fails.
- `response_model` on every route; never return ORM objects or untyped dicts.
- Business routes live under `/api` (only the `/healthz` and `/readyz` probes are outside); routers are mounted from `discover_routers()`, which the inventory test also uses — never rely on FastAPI internals.
- Pagination with `limit`/`offset` or a cursor, always `total`/`has_more`; a hard max on `limit`.
- Mutations accept an `Idempotency-Key` header where running twice does harm.
- Rate limiting via slowapi for auth and write endpoints.
- `/healthz` (liveness) and `/readyz` (readiness) for Kubernetes probes.

## NEVER
| Anti-pattern | Alternative |
|---|---|
| `HTTPException` in services | domain exception, mapping in a handler |
| route without auth dependency | explicit `public` or a role check |
| `httpx.AsyncClient()` inline | via `Depends`, context manager, explicit timeout |
| sync DB/IO in an async route | async driver or `run_in_threadpool` |
| raw exception text to the client | generic message + correlation id |
| CORS `allow_origins=["*"]` with credentials | origin allowlist from settings |

## Security rules
- OWASP API Top 10: object-level authZ (IDOR) checked in the service, not only the role; mass assignment prevented with separate Create/Update schemas (`extra="forbid"`).
- Security headers middleware (HSTS, X-Content-Type-Options, CSP `frame-ancestors`); `TrustedHostMiddleware` in production.
- Request body limit; timeouts on outbound calls; SSRF: outbound URLs against an allowlist.
- `/docs` and `/openapi.json` off in production or behind auth.
- Tokens validated per guardrail-jwt and guardrail-oauth2-oidc.

## Test rules (TDD)
- Per endpoint at least: happy path, every error status (400/401/403/404/409/422), authorization per role, edge cases (see guardrail-pytest).
- Route inventory test: every discovered route has an auth dependency, a `response_model` and the `/api` prefix.

## Automatic check
- Semgrep `p/owasp-top-ten` + kit rules; the route inventory test.
- Contract test: the generated OpenAPI is compared with the committed contract when the API is consumed by another application (guardrail-openapi; breaking change ⇒ ADR + rebuild-not-patch).

## Source
python-backend-expert §Project Structure, §Non-Negotiables 2/3, §Patterns (DI, idempotency, pagination), §Quick Decision Rules; references/patterns.md (exceptions, router).
