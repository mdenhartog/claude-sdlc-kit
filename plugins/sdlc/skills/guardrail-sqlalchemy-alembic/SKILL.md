---
name: guardrail-sqlalchemy-alembic
description: >
  Coding guardrail for SQLAlchemy 2.x (async) and Alembic migrations: mapped models, sessions,
  transactions, query safety, loading strategies and reversible migrations. Load when creating or
  reviewing models, queries, repositories or migrations in a project whose CLAUDE.md lists
  guardrail-sqlalchemy-alembic as active.
---

# Guardrail: SQLAlchemy 2.x + Alembic

## MUST
- Models with `Mapped[T]` + `mapped_column()`; always `created_at`/`updated_at` with `server_default`, timestamps as `timestamptz`.
- Store enums as `String` (portable).
- Only `AsyncSession` via `Depends(get_db)`; never mix sync and async sessions.
- Explicit transaction boundaries: `async with session.begin():` for multiple statements.
- Loading strategy on the relationship (`lazy="selectin"`) or inside the query function — **never** `selectinload(...)` as a module-level constant (forces mapper configuration at import time).
- After every model change: `alembic revision --autogenerate -m "..."`, review and commit the migration.
- Alembic `env.py` imports models automatically (derived from `app/models/`), or a static test guarantees completeness.
- Every migration has a working `downgrade()`; destructive changes in two releases (expand → contract).

## NEVER
- `Column()`/`relationship()` without `Mapped`.
- String-formatted SQL or `text()` with f-strings — always parameters.
- N+1 queries in lists; implicit lazy loading in async context.
- Running migrations by hand in production outside the release pipeline.

## Security rules
- The app's database user has least privilege (no DDL at runtime; migrations with a separate role).
- Object-level authorization: queries always filter on owner/tenant where applicable.
- PII columns marked (`info={"pii": True}`) and covered by the threat model; encryption at rest where required.

## Test rules (TDD)
- Repository/service tests against real Postgres via testcontainers, not SQLite.
- Migration test in CI: `upgrade head` → `downgrade base` → `upgrade head` on an empty DB.
- N+1 test for list endpoints (query-counter fixture).

## Automatic check
- Semgrep `python.sqlalchemy.security.*` + kit rule `kit-module-level-loader-option`.
- CI: migration round trip and `alembic check` (fails on a missing migration).

## Source
python-backend-expert §Typing (SQLAlchemy), §Async, anti-patterns (Column, loader constant, registration list), §Quick Decision Rules (model, migrations, enums); references/patterns.md (model, DB session).
