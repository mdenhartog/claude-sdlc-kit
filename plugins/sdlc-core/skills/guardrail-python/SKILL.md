---
name: guardrail-python
description: >
  Coding guardrail for the Python language itself (3.12+): typing, PEP compliance, ruff/pyright
  configuration, error handling, logging, imports and module structure. Load whenever you write,
  review, refactor or test any Python code in a project whose CLAUDE.md lists guardrail-python
  as active. Framework rules live in guardrail-fastapi, guardrail-pydantic, guardrail-sqlalchemy-alembic.
---

# Guardrail: Python

## Scope & versies
- Python ≥ 3.12, package manager **uv**, dependency groups via PEP 735 (`[dependency-groups]`).
- Versiebeleid: altijd laatste stabiele versie; pin met `>=` na web-check van de actuele versie. Geen versie bekend → `>=` zonder nummer + `# pin to latest stable`.

## MUST
- Volledige type-annotaties op elke functie, attribuut en returnwaarde; `pyright --strict` groen.
- PEP 585/604: `list[str]`, `dict[str, int]`, `X | None`; PEP 695 `type Alias = ...`; `Self` voor fluent returns; `ParamSpec` voor decorators; `zip(..., strict=True)`.
- Google-style docstrings (PEP 257) op elke publieke klasse/functie, inclusief `Raises:`.
- Eén verantwoordelijkheid per functie; de naam beschrijft exact wat hij doet. Guard clauses i.p.v. diepe nesting.
- Domein-exceptiehiërarchie in `core/exceptions.py`; `raise ... from err`; nooit stil slikken — eerst loggen.
- Module-logger `logger = logging.getLogger(__name__)`, gestructureerde events `logger.info("user.created", extra={...})` (zie `references/logging.md`).
- Absolute imports; volgorde stdlib → third-party → lokaal; `__all__` voor publieke API.
- Tijd altijd timezone-aware: `datetime.now(UTC)`.
- Constanten i.p.v. magic values; immutabele value-objects.
- Registraties (modules, routers, modellen) afleiden uit het filesystem i.p.v. een handmatige lijst; moet een lijst blijven → statische test die volledigheid controleert.
- Een eindige sleutelset die op meerdere plekken staat (`Literal[...]`, dict, enum): bij elke wijziging álle declaraties grep'en en de falende tests opnieuw draaien.

## NEVER
| Anti-pattern | Alternatief |
|---|---|
| `typing.Optional/List/Dict` | `X \| None`, `list[...]`, `dict[...]` |
| bare `except Exception:` | specifieke exceptions, loggen, re-raise |
| `os.environ["X"]` | pydantic-settings (guardrail-pydantic) |
| `datetime.utcnow()` | `datetime.now(UTC)` |
| mutable default args | `field(default_factory=list)` |
| `# type: ignore` zonder code | `# type: ignore[specific-error]` + reden |
| `from x import *` | expliciete imports |
| `assert` voor runtime-validatie | `if not x: raise ValueError(...)` |
| `print()` | logger |
| `Any` als returntype | concrete types/generics |
| foutstrings retourneren | getypeerde exceptions |
| uitgecommentarieerde code | verwijderen (ruff `ERA`) |
| `time.sleep()` in async code | `await asyncio.sleep()` |

## Security-regels
- Geen secrets in code of logs; geen tokens, wachtwoorden of PII in log-`extra`.
- Geen `eval`/`exec`/`pickle.loads` op externe input; `subprocess` alleen met lijst-argumenten, nooit `shell=True` met input.
- Bestandspaden uit input normaliseren en binnen een toegestane root houden (path traversal).
- Bandit-regels (ruff `S`) staan aan en worden niet genegeerd zonder `# noqa: S###` + motivatie.

## Test-regels (TDD)
- Eerst falende test, dan code (zie guardrail-pytest). Na elke wijziging aan een testbestand het **hele** bestand draaien.
- Ongebruikte import bepalen: grep op het hele woord (`\bsettings\b`), niet op `settings\.`.
- Een in een taak genoemde "bestaande conventie" eerst letterlijk grep'en; geen hit = melden en de echte stijl volgen.

## Automatische check
`pyproject.toml` (uit de project-template):
```toml
[tool.ruff]
target-version = "py312"
line-length = 120
[tool.ruff.lint]
select = ["E","W","F","I","N","UP","B","A","C4","SIM","TCH","RUF","ASYNC","S","PT","DTZ","ERA","TID","ANN","D","C90","PL"]
ignore = ["D100","D104"]
[tool.ruff.lint.mccabe]
max-complexity = 8
[tool.ruff.lint.pydocstyle]
convention = "google"
[tool.pyright]
typeCheckingMode = "strict"
```
Pre-commit: `ruff check --fix`, `ruff format`, `pyright`, `bandit -c pyproject.toml`, `vulture --min-confidence 80`. CI: idem + `xenon --max-absolute B`.

## Bron
python-backend-expert §Version Policy, §PEP Compliance, §Tooling, §Non-Negotiables 1/3/4/6/7, §Patterns/Anti-patterns (algemeen deel); references/tracing.md §Logging setup.
