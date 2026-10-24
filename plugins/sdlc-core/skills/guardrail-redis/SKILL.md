---
name: guardrail-redis
description: >
  Optional coding guardrail for Redis usage from Python (cache, rate limiting, locks, broker):
  key design, TTLs, serialization, connection handling, security and testing. Load only when the
  project's CLAUDE.md lists guardrail-redis as active and you write, review or test Redis code.
---

# Guardrail: Redis (optioneel)

## MUST
- Async client (`redis.asyncio`) via een gedeelde connection pool, geïnjecteerd via `Depends`/lifespan.
- Key-schema `{app}:{domain}:{id}:{aspect}`, vastgelegd als constanten; **elke cache-key heeft een TTL**.
- Cache is altijd afleidbaar: bij een miss of storing valt de code terug op de bron (Redis-uitval mag geen dataverlies geven).
- Serialisatie via JSON/Pydantic, met versie in de key bij schemawijziging.
- Distributed locks met timeout en eigenaar-token (bv. `redis.lock` met `timeout` + `blocking_timeout`).

## NEVER
- `KEYS *` in productiecode (gebruik `SCAN`).
- Pickle als serializer.
- Gevoelige data (tokens, PII) in cache zonder noodzaak, encryptie en korte TTL.

## Security-regels
- AUTH/ACL verplicht, TLS buiten het cluster, alleen intern bereikbaar (NetworkPolicy).
- Gevaarlijke commando's (`FLUSHALL`, `CONFIG`) uitgeschakeld voor de app-gebruiker via ACL.

## Test-regels (TDD)
- Unit: mock volgens `references/testing.md`; integratie: echte Redis via testcontainers.
- Test gedrag bij Redis-uitval (fallback naar bron).

## Automatische check
- Semgrep custom regels: `.keys(` op redis-client; `set(` zonder `ex=`/`px=`.

## Bron
python-backend-expert stack (redis), references/testing.md §Redis Mock.
