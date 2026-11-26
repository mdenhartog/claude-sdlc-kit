---
name: guardrail-redis
description: >
  Optional coding guardrail for Redis usage from Python (cache, rate limiting, locks, broker):
  key design, TTLs, serialization, connection handling, security and testing. Load only when the
  project's CLAUDE.md lists guardrail-redis as active and you write, review or test Redis code.
---

# Guardrail: Redis (optional)

Python clients. Node.js with Valkey or Redis: guardrail-valkey.

## MUST
- Async client (`redis.asyncio`) through a shared connection pool, injected via `Depends`/lifespan.
- Key schema `{app}:{domain}:{id}:{aspect}`, defined as constants; **every cache key has a TTL**.
- The cache is always derivable: on a miss or outage the code falls back to the source (a Redis outage must not lose data).
- Serialisation via JSON/Pydantic, with a version in the key when the schema changes.
- Distributed locks with a timeout and an owner token (e.g. `redis.lock` with `timeout` + `blocking_timeout`).

## NEVER
- `KEYS *` in production code (use `SCAN`).
- Pickle as serializer.
- Sensitive data (tokens, PII) in the cache without an ADR, minimisation, a short TTL, no persistence, encryption at rest, and an integrity check (HMAC) where tampering matters.

## Security rules
- AUTH/ACL mandatory, TLS outside the cluster, internal access only (NetworkPolicy).
- Dangerous commands (`FLUSHALL`, `CONFIG`) disabled for the app user via ACL.

## Test rules (TDD)
- Unit: mock per `references/testing.md`; integration: real Redis via testcontainers.
- Test the behaviour during a Redis outage (fallback to the source).

## Automatic check
- Semgrep custom rules: `.keys(` on a redis client; `set(` without `ex=`/`px=`.

## Source
python-backend-expert stack (redis), references/testing.md §Redis Mock.
