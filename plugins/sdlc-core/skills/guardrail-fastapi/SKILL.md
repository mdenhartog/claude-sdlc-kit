---
name: guardrail-fastapi
description: >
  Coding guardrail for FastAPI backends: app factory and lifespan, routers, service layer,
  dependency injection, authorization per route, error mapping, pagination, idempotency,
  rate limiting and outbound HTTP clients. Load when creating, reviewing or testing FastAPI
  endpoints or services in a project whose CLAUDE.md lists guardrail-fastapi as active.
---

# Guardrail: FastAPI

## Scope & versies
FastAPI + uvicorn[standard] + httpx + slowapi, altijd laatste stabiele versie. Combineer met guardrail-python, guardrail-pydantic, guardrail-sqlalchemy-alembic.

## Structuur (layer-based)
```
app/main.py          # app factory, lifespan, middleware, exception handlers
app/config.py        # pydantic-settings
app/dependencies.py  # gedeelde Depends: db, auth, http-client
app/routers/{domain}.py
app/services/{domain}_service.py
app/schemas/{domain}.py
app/models/{domain}.py
app/core/{exceptions,security,logging,constants}.py
```

## MUST
- Route handlers en services zijn `async def`; services bevatten businesslogica, routers vertalen alleen HTTP ↔ domein.
- Services raisen domein-exceptions; exception-handlers mappen naar HTTP-status + gestructureerde detail (zie `references/patterns.md`).
- Dependency injection via `Depends` voor services, db-sessie, auth en `httpx.AsyncClient` (nooit inline aanmaken).
- **Elke route heeft een expliciete authZ-dependency** (`Depends(require_role(...))` of `Depends(public)`); ontbreekt hij, dan faalt de route-inventaris-test.
- `response_model` op elke route; nooit ORM-objecten of ongetypeerde dicts teruggeven.
- Paginatie met `limit`/`offset` of cursor, altijd `total`/`has_more`; harde max op `limit`.
- Mutaties accepteren een `Idempotency-Key`-header waar dubbel uitvoeren schade doet.
- Rate limiting via slowapi voor auth- en schrijf-endpoints.
- Routers automatisch mounten (afgeleid uit `app/routers/`), met een test dat elke router gemount is.
- `/healthz` (liveness) en `/readyz` (readiness) voor Kubernetes-probes.

## NEVER
| Anti-pattern | Alternatief |
|---|---|
| `HTTPException` in services | domein-exception, mapping in handler |
| route zonder auth-dependency | expliciet `public` of rol-check |
| `httpx.AsyncClient()` inline | via `Depends`, context manager |
| sync DB/IO in async route | async driver of `run_in_threadpool` |
| ruwe exception-tekst naar client | generieke melding + correlatie-id |
| CORS `allow_origins=["*"]` met credentials | origin-allowlist uit settings |

## Security-regels
- OWASP API Top 10: object-level authZ (IDOR) in de service controleren, niet alleen de rol; mass assignment voorkomen met aparte Create/Update-schema's (`extra="forbid"`).
- Security-headers middleware (HSTS, X-Content-Type-Options, CSP `frame-ancestors`); `TrustedHostMiddleware` in productie.
- Limiet op request-body; timeouts op uitgaande calls; SSRF: uitgaande URL's tegen een allowlist.
- `/docs` en `/openapi.json` uit in productie of achter auth.
- Tokens valideren volgens guardrail-jwt en guardrail-oauth2-oidc.

## Test-regels (TDD)
- Per endpoint minimaal: happy path, elke foutstatus (400/401/403/404/409/422), autorisatie per rol, randgevallen (zie guardrail-pytest).
- Route-inventaris-test: alle routes in `app.routes` hebben een auth-dependency en een `response_model`.

## Automatische check
- Semgrep `p/fastapi` + `p/owasp-top-ten`; custom regel "route zonder auth-dependency".
- Contracttest: gegenereerde OpenAPI vergeleken met gecommitte `openapi.json` (breaking change ⇒ ADR + rebuild-not-patch).

## Bron
python-backend-expert §Project Structure, §Non-Negotiables 2/3, §Patterns (DI, idempotency, pagination), §Quick Decision Rules; references/patterns.md (exceptions, router).
