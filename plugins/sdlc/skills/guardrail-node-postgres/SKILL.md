---
name: guardrail-node-postgres
description: >
  Coding guardrail for PostgreSQL used from Node.js through node-postgres (`pg`) and node-pg-migrate
  with SQL migrations, locally in Docker and on a managed service such as Amazon Aurora/RDS: one store
  module per owner, parameterised queries, owner or tenant predicates, pool and timeout settings,
  transactions on one client, advisory locks, migrations as a deploy job, roles and grants with least
  privilege, SECURITY DEFINER functions, partitioned tables, TLS that fails closed, error leakage, and
  tests against a real Postgres per run. Load when writing, reviewing or testing SQL, migrations or
  database code in a Node.js project whose CLAUDE.md lists guardrail-node-postgres as active.
---

# Guardrail: PostgreSQL from Node.js

## Scope & versions

- PostgreSQL: a supported major (state 2026-11: 17 and 18); local, CI and production on the same major; local and CI images pinned by digest.
- Driver `pg` (MIT), state 2026-11: 8.23.x; migrations `node-pg-migrate` (MIT, no install scripts) 9.x with SQL files.
- Applies to Node.js code that talks to Postgres, migrations, role bootstrap scripts and their tests. The principles match guardrail-sqlalchemy-alembic (Python); pgvector and TimescaleDB rules apply too, with their objects created in node-pg-migrate SQL migrations instead of Alembic.
- Combine with: guardrail-node-javascript (settings module, logging, error serialiser), guardrail-tls-certificates, guardrail-docker, guardrail-compose; outbox and idempotency: guardrail-async-events; GxP audit trails: guardrail-gxp-data-integrity.

## MUST

- **One store module per owning component** imports `pg`; a component reads and writes only its own schema; cross-schema access goes through a function the owner grants.
- **Parameterised queries** (`$1, $2`) for every value, also in PL/pgSQL (`EXECUTE … USING`); identifiers and sort orders from a frozen allow-list in code.
- **Owner or tenant predicate in the same statement** for rows that belong to a user or tenant (`WHERE id = $1 AND tenant_id = $2`), never fetch-then-check; or row-level security with `FORCE ROW LEVEL SECURITY`.
- **Pool and session settings explicit** (ASVS 5.0 V13.2.6): `max`, `idleTimeoutMillis`, `connectionTimeoutMillis` (default 0 waits forever), `keepAlive`, `maxLifetimeSeconds` (rebalance after failover and credential rotation), `statement_timeout`, `query_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`, `application_name`; a `pool.on('error')` listener. Size: `max` × instances × services stays below the server's `max_connections`, or use a proxy (e.g. RDS Proxy).
- **Transactions on one client**: `pool.connect()` → `BEGIN` … `COMMIT`/`ROLLBACK` → `release()` in `finally`; `release(true)` when `ROLLBACK` fails. Never `pool.query('BEGIN')`.
- **Advisory locks**: transaction-level (`pg_try_advisory_xact_lock`) by default; a session lock only on a dedicated client, unlocked and released with `release(true)` in `finally` (a session lock survives `release()` and ignores rollback). Lock keys are named constants; an unknown name throws.
- **Migrations are a deploy step**: SQL files with `-- Up Migration` (and `-- Down Migration` or a written reason why not), run by a one-shot job before the rollout (Kubernetes Job, Helm pre-upgrade hook, ECS run-task, CI step) under a migrator role with its own connection setting, node-pg-migrate's advisory lock on, `SET lock_timeout` in each migration. Expand–contract: the previous release must run against the new schema. `CREATE INDEX CONCURRENTLY` goes in a migration marked `-- no transaction`.
- **Roles per purpose**, created by a bootstrap script outside migrations: a migrator/owner, an app role with only the table rights it needs, NOLOGIN owners for protected tables. `REVOKE ALL ON SCHEMA public FROM PUBLIC`, `REVOKE CONNECT, TEMPORARY ON DATABASE … FROM PUBLIC` (then grant to the roles), `ALTER DEFAULT PRIVILEGES FOR ROLE <migrator> REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`.
- **SECURITY DEFINER functions**: `SET search_path = pg_catalog, pg_temp`, every object schema-qualified, owned by a NOLOGIN role, `REVOKE ALL … FROM PUBLIC` and explicit `GRANT EXECUTE` in the same migration.
- **TLS fails closed**: for a non-loopback host the store module throws at start when no CA is configured; `ssl: { ca, rejectUnauthorized: true }` with the full CA bundle (managed services: the provider bundle, e.g. the RDS global bundle, fetched at build time with a checksum and refreshed on CA rotation). `pg` does not read `PGSSLROOTCERT`, and `config.ssl` replaces connection-string SSL settings. The server forces TLS (e.g. `rds.force_ssl=1` set in the parameter group as infrastructure code).
- **Credentials**: from secret files (read-only mount, mode 0400, owned by the app user) or short-lived tokens via an async `password` function (e.g. `@aws-sdk/rds-signer`; a token is only checked at connect); never in a connection string or a log.
- **Partitioned tables**: every unique key contains the partition key; partitions created ahead by a job; retention is a tested job run by the owner role.
- **IDs**: UUIDv7 generated in Node, or `uuidv7()` from PostgreSQL 18; `gen_random_uuid()` for v4.

## NEVER

| Anti-pattern | Alternative |
|---|---|
| SQL built with template strings or `+` from values; `escapeLiteral` for values | `$n` parameters; allow-listed identifiers |
| the app connecting as the owner, master user or `rds_superuser` | a least-privilege app role |
| `sslmode=require`/`prefer`/`no-verify`, or no `ssl` for a remote host | an explicit CA with `rejectUnauthorized: true` |
| `pool.query` for statements of one transaction | one client from `pool.connect()` |
| logging `message`, `detail`, `where`, `hint` or `internalQuery` of a `DatabaseError` | `code`, `constraint`, `table`, `routine` (see the reference) |
| fetch a row by id, then check its owner in code | the owner/tenant predicate in the query, or RLS |
| `DROP`/`TRUNCATE`/`ALTER` in application code; migrations at request time or app start | migrations in the deploy job |
| `CREATE EXTENSION` or tablespaces outside migrations | migrations; only extensions the managed service supports |

## Security rules

- Parameterised queries everywhere (ASVS 5.0 V1.2.4); object-level authorization in the query (V8.2.2); generic errors to clients (V16.5.1); no row values in logs (V16.2.5).
- Least-privilege accounts, no default credentials, secrets in a vault or secret files with rotation (V13.2.2, V13.2.3, V13.3.1, V13.3.4); short-lived IAM tokens where the platform offers them (V13.2.1).
- TLS on every non-loopback connection with validation against a pinned CA (V12.3.1, V12.3.2, V12.3.4); TLS verification in general: guardrail-tls-certificates.
- Append-only tables: the app role gets `INSERT` (or a definer function) only; `UPDATE`, `DELETE`, `TRUNCATE` revoked and tested.
- Managed services (e.g. Aurora/RDS): storage encryption with a KMS key at creation, deletion protection, backups and point-in-time recovery matching the RTO/RPO, `log_min_duration_statement` and a server-side `idle_in_transaction_session_timeout` in the parameter group.

## Test rules (TDD)

- Unit tests with an in-memory fake of the store port for business branches; SQL, migrations and grants against a real Postgres of the same major.
- Each run gets its own database (migrations from scratch, or `CREATE DATABASE … TEMPLATE`, which needs `CREATEDB` and no other session on the template) and a guard that refuses any other database name; dropped at the end, followed by a leak check.
- Config contract: building the pool sets every option above and an `error` listener; a remote host without CA throws; `NODE_TLS_REJECT_UNAUTHORIZED=0` stops startup (guardrail-node-javascript).
- Failure paths: `statement_timeout` → SQLSTATE `57014` and the client is usable again; `lock_timeout` → `55P03`; a failing callback rolls back (a second connection sees no row); a failing `ROLLBACK` (backend terminated) leads to `release(true)` and a working next query; two callers of a lock started together through a barrier promise — one runs, one skips (no `setTimeout` ordering).
- Catalog tests: PUBLIC has no `CREATE` on `public` and no `CONNECT`/`TEMPORARY`; every `prosecdef` function has `search_path` in `proconfig`; the app role gets `permission denied` on what it must not touch; another tenant's id returns nothing.
- Migration tests: up from empty, up from the previous release's schema with data, down where provided; retention with an injected clock.
- TLS with a wrong CA fails with a certificate error, never plaintext (nightly, against a TLS-enabled Postgres).
- CI: a digest-pinned Postgres on `127.0.0.1` with throw-away credentials; wait for readiness (GitHub Actions `options: --health-cmd pg_isready`; Bitbucket services have no health check, so loop `until pg_isready -h 127.0.0.1` and set the service `memory:`).

## Automatic check

- Semgrep (references): `.query(` with an interpolated template literal or string concatenation (also through a variable); `BEGIN`/`START TRANSACTION` (case-insensitive) through `pool.query`; `DROP|TRUNCATE|ALTER` in `.query(` outside migrations; `sslmode=(disable|allow|prefer|require|no-verify)` in code, `.env*` and compose files; only store modules import `pg`. TLS verification disabled: kit rule `kit-tls-verification-disabled` (guardrail-tls-certificates).
- Migration lint in CI: every file has an Up section; `SECURITY DEFINER` without `SET search_path`, or without `REVOKE … FROM PUBLIC`, fails.
- The catalog, migration, failure-path and lock tests run on every pull request.

## References

- `references/pool-tls-errors.md`: pool construction, CA handling, a transaction helper, a lock helper, an error serialiser and the Semgrep rules.

## Source

- node-postgres docs (pool, client, connecting, ssl, queries, transactions, utilities) and source (`defaults.js`, `connection-parameters.js`, `pg-protocol/messages.ts`); pg 8.23.1, pg-connection-string 2.14.1 (npm), checked 2026-11-26.
- node-pg-migrate 9.0.0 (npm, `runner.ts`, `sqlMigration.ts`, CLI docs).
- PostgreSQL 17 docs: privileges, schemas, ALTER DEFAULT PRIVILEGES, CREATE FUNCTION, GRANT, row security, partitioning, explicit locking, protocol error fields, template databases; release notes 15 and 16; PostgreSQL 18 UUID functions.
- Amazon Aurora PostgreSQL docs: security, SSL/TLS and CA rotation, rds_superuser, IAM database authentication, parameter groups.
- OWASP SQL Injection Prevention and Query Parameterization cheat sheets; OWASP ASVS 5.0 (V1, V8, V12, V13, V16).
