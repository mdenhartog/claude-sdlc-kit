---
name: guardrail-pytest
description: >
  Testing guardrail for Python with pytest: strict TDD order, test categories, fixtures,
  testcontainers, factories, HTTP mocking, property-based testing and coverage thresholds.
  Load whenever you write or review Python tests, or start implementing Python code test-first,
  in a project whose CLAUDE.md lists guardrail-pytest as active.
---

# Guardrail: pytest (TDD)

## MUST — TDD-volgorde
1. Schrijf de test uit het acceptatiecriterium (Given/When/Then) van de unit.
2. Draai hem en **toon dat hij faalt om de juiste reden** (rood).
3. Minimale code tot groen. 4. Refactor met groene tests. 5. Commit de test vóór of samen met de code.

## MUST — structuur
- Drie categorieën per feature: `test_{domain}_api.py` (HTTP-integratie), `test_{domain}_service.py` (unit), `test_{domain}_edge.py` (randgevallen, grenzen, misbruik).
- Fixtures in `conftest.py`; testdata via factories, nooit gedeelde mutable data.
- Echte Postgres via testcontainers voor DB-code; externe HTTP met `respx`.
- Property-based tests met Hypothesis voor parsers, validatie en rekenlogica.
- Security-acceptatiecriteria uit het threat-model zijn óók tests (bv. "gebruiker A kan resource van B niet lezen").
- Timeout/budget-tests: sleep-tijd en budget duidelijk uit elkaar (≥10×), anders flaky.
- Na wijziging van een testbestand het **hele** bestand draaien.

## NEVER
- Mocks op eigen implementatiedetails (mock alleen grenzen: netwerk, klok, extern systeem).
- `time.sleep` in tests; gebruik fake clocks of conditie-gebaseerd wachten.
- Tests aanpassen tot ze groen zijn terwijl het contract niet wijzigde. Contract gewijzigd ⇒ rebuild-not-patch.
- `pytest.skip` zonder verwijzing naar ADR of issue.

## Security-regels
- Geen echte secrets of productiedata in fixtures; testwaarden herkenbaar (`test-…`).
- Negatieve tests voor authN/authZ, input-validatie en rate limiting per endpoint.

## Automatische check
```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
addopts = "-q --strict-markers --cov=app --cov-branch --cov-fail-under=90"
```
- CI: `pytest` + `diff-cover --fail-under=90` op gewijzigde regels; `mutmut` op kernlogica per release.
- De TDD-guard-hook van de kit blokkeert productiecode-edits zonder bijbehorende testwijziging.

## Referenties
`references/testing.md` — conftest met testcontainers, factories, voorbeelden per categorie, respx, pytest-config.

## Bron
python-backend-expert §Quick Decision Rules (Tests), §Test & Import Maintenance; references/testing.md (behalve Redis Mock → guardrail-redis).
