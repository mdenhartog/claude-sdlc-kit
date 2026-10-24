---
name: guardrail-sqlalchemy-alembic
description: >
  Coding guardrail for SQLAlchemy 2.0 (async) and Alembic migrations: mapped models, sessions,
  transactions, query safety, loading strategies and reversible migrations. Load when creating or
  reviewing models, queries, repositories or migrations in a project whose CLAUDE.md lists
  guardrail-sqlalchemy-alembic as active.
---

# Guardrail: SQLAlchemy 2.0 + Alembic

## MUST
- Modellen met `Mapped[T]` + `mapped_column()`; altijd `created_at`/`updated_at` met `server_default`, timestamps als `timestamptz`.
- Enums opslaan als `String` (portabel).
- Uitsluitend `AsyncSession` via `Depends(get_db)`; nooit sync en async sessies mengen.
- Expliciete transactiegrenzen: `async with session.begin():` voor meerdere statements.
- Loading-strategie op de relatie (`lazy="selectin"`) of binnen de queryfunctie — **nooit** `selectinload(...)` als module-constante (forceert mapper-configuratie bij import).
- Na elke modelwijziging: `alembic revision --autogenerate -m "..."`, migratie reviewen en committen.
- Alembic `env.py` importeert modellen automatisch (afgeleid uit `app/models/`), of een statische test borgt de volledigheid.
- Elke migratie heeft een werkende `downgrade()`; destructieve wijzigingen in twee releases (expand → contract).

## NEVER
- `Column()`/`relationship()` zonder `Mapped`.
- String-geformatteerde SQL of `text()` met f-strings — altijd parameters.
- N+1-queries in lijsten; impliciete lazy loading in async context.
- Migraties handmatig in productie draaien buiten de release-pijplijn.

## Security-regels
- App-databasegebruiker heeft least privilege (geen DDL in runtime; migraties met een aparte rol).
- Object-level autorisatie: queries filteren altijd op eigenaar/tenant waar van toepassing.
- PII-kolommen gemarkeerd (`info={"pii": True}`) en opgenomen in het threat-model; encryptie at rest waar vereist.

## Test-regels (TDD)
- Repository/service-tests tegen echte Postgres via testcontainers, niet tegen SQLite.
- Migratietest in CI: `upgrade head` → `downgrade base` → `upgrade head` op een lege DB.
- N+1-test voor lijst-endpoints (query-teller fixture).

## Automatische check
- Semgrep `python.sqlalchemy.security.*` + custom regel "module-level loader option".
- CI: migratie-roundtrip en `alembic check` (faalt bij ontbrekende migratie).

## Bron
python-backend-expert §Typing (SQLAlchemy), §Async, anti-patterns (Column, loader-constante, registratielijst), §Quick Decision Rules (model, migrations, enums); references/patterns.md (model, DB session).
