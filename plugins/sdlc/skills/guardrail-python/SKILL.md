---
name: guardrail-python
description: >
  Coding guardrail for the Python language itself (3.12+): typing, PEP compliance, ruff/pyright
  configuration, error handling, logging, imports and module structure. Load whenever you write,
  review, refactor or test any Python code in a project whose CLAUDE.md lists guardrail-python
  as active. Framework rules live in guardrail-fastapi, guardrail-pydantic, guardrail-sqlalchemy-alembic.
---

# Guardrail: Python

## Scope & versions
- Python ≥ 3.12, package manager **uv**, dependency groups via PEP 735 (`[dependency-groups]`).
- Version policy: always the latest stable version; pin with `>=` after checking the current version on the web. Version unknown → `>=` without a number + `# pin to latest stable`.

## MUST
- Full type annotations on every function, attribute and return value; `pyright --strict` green.
- PEP 585/604: `list[str]`, `dict[str, int]`, `X | None`; PEP 695 `type Alias = ...`; `Self` for fluent returns; `ParamSpec` for decorators; `zip(..., strict=True)`.
- Google-style docstrings (PEP 257) on every public class/function, including `Raises:`.
- One responsibility per function; the name says exactly what it does. Guard clauses instead of deep nesting.
- Domain exception hierarchy in `core/exceptions.py`; `raise ... from err`; never swallow silently — log first.
- Module logger `logger = logging.getLogger(__name__)`, structured events `logger.info("user.created", extra={...})` (see `references/logging.md`).
- Absolute imports; order stdlib → third-party → local; `__all__` for the public API.
- Time is always timezone-aware: `datetime.now(UTC)`.
- Constants instead of magic values; immutable value objects.
- Registrations (modules, routers, models) are derived from the filesystem instead of a hand-maintained list; if a list must stay → a static test that checks completeness.
- A finite key set declared in several places (`Literal[...]`, dict, enum): on every change grep all declarations and re-run the failing tests.

## NEVER
| Anti-pattern | Alternative |
|---|---|
| `typing.Optional/List/Dict` | `X \| None`, `list[...]`, `dict[...]` |
| bare `except Exception:` | specific exceptions, log, re-raise |
| `os.environ["X"]` | pydantic-settings (guardrail-pydantic) |
| `datetime.utcnow()` | `datetime.now(UTC)` |
| mutable default args | `field(default_factory=list)` |
| `# type: ignore` without a code | `# type: ignore[specific-error]` + reason |
| `from x import *` | explicit imports |
| `assert` for runtime validation | `if not x: raise ValueError(...)` |
| `print()` | logger |
| `Any` as return type | concrete types/generics |
| returning error strings | typed exceptions |
| commented-out code | delete it (ruff `ERA`) |
| `time.sleep()` in async code | `await asyncio.sleep()` |

## Security rules
- No secrets in code or logs; no tokens, passwords or PII in log `extra`.
- No `eval`/`exec`/`pickle.loads` on external input; `subprocess` only with list arguments, never `shell=True` with input.
- Normalise file paths from input and keep them inside an allowed root (path traversal).
- Bandit rules (ruff `S`) are on and are not ignored without `# noqa: S###` + justification.

## Test rules (TDD)
- Failing test first, then code (see guardrail-pytest). After every change to a test file run the **whole** file.
- Deciding whether an import is unused: grep for the whole word (`\bsettings\b`), not for `settings\.`.
- An "existing convention" named in a task is grepped literally first; no hit = report it and follow the real style.

## Automatic check
`pyproject.toml` (from the project template): ruff with `E,W,F,I,N,UP,B,A,C4,SIM,TC,RUF,ASYNC,S,PT,DTZ,ERA,TID,ANN,D,C90,PL`, mccabe max complexity 8, Google docstrings; `pyright` strict.
Pre-commit: `ruff check --fix`, `ruff format`, `pyright`, `bandit`. CI: the same + `vulture`, `xenon --max-absolute B`, `deptry`, `pip-audit`.

## Source
python-backend-expert §Version Policy, §PEP Compliance, §Tooling, §Non-Negotiables 1/3/4/6/7, §Patterns/Anti-patterns (general part); references/tracing.md §Logging setup.
