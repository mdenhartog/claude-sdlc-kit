# Backend

- Lagen: `app/routers` (HTTP) → `app/services` (logica) → `app/models` / `app/schemas`; gedeelde dependencies in `app/dependencies.py`.
- Routers worden automatisch gemount uit `app/routers/`; elke route heeft een auth-dependency (`public` of een rol-check) en een `response_model` — `tests/test_route_inventory.py` controleert dit.
- Tests: `uv run pytest` (coverage-drempel in `pyproject.toml`); lint: `uv run ruff check . && uv run pyright`.
- Guardrails: guardrail-python, guardrail-fastapi, guardrail-pydantic, guardrail-sqlalchemy-alembic, guardrail-pytest (+ actieve optionele uit de root-CLAUDE.md).
