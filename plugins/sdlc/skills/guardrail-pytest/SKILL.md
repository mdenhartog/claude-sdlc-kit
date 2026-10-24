---
name: guardrail-pytest
description: >
  Testing guardrail for Python with pytest: strict TDD order, test categories, fixtures,
  testcontainers, factories, HTTP mocking, property-based testing and coverage thresholds.
  Load whenever you write or review Python tests, or start implementing Python code test-first,
  in a project whose CLAUDE.md lists guardrail-pytest as active.
---

# Guardrail: pytest (TDD)

## MUST — TDD order
1. Write the test from the unit's acceptance criterion (Given/When/Then).
2. Run it and **show that it fails for the right reason** (red).
3. Minimal code until green. 4. Refactor with green tests. 5. Commit the test before or together with the code.

## MUST — structure
- Three categories per feature: `test_{domain}_api.py` (HTTP integration), `test_{domain}_service.py` (unit), `test_{domain}_edge.py` (edge cases, limits, abuse).
- Fixtures in `conftest.py`; test data via factories, never shared mutable data.
- Real Postgres via testcontainers for DB code; outbound HTTP with `respx`.
- Property-based tests with Hypothesis for parsers, validation and calculations.
- Security acceptance criteria from the threat model are tests too (e.g. "user A cannot read B's resource").
- Timeout/budget tests: keep the sleep and the budget far apart (≥ 10×), otherwise flaky.
- After changing a test file run the **whole** file.

## NEVER
- Mocks of your own implementation details (mock only boundaries: network, clock, external system).
- `time.sleep` in tests; use fake clocks or condition-based waiting.
- Changing tests until they pass while the contract did not change. Contract changed ⇒ rebuild-not-patch.
- `pytest.skip` without a reference to an ADR or issue.

## Security rules
- No real secrets or production data in fixtures; test values recognisable (`test-…`).
- Negative tests for authN/authZ, input validation and rate limiting per endpoint.

## Automatic check
```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
addopts = "-q --strict-markers --cov=app --cov-branch --cov-fail-under=90"
```
- CI: `pytest` + `diff-cover --fail-under=90` on changed lines; `mutmut` on core logic per release.
- The kit's TDD-guard hook blocks production code edits without a matching test change.

## References
`references/testing.md` — conftest with testcontainers, factories, examples per category, respx, pytest config.

## Source
python-backend-expert §Quick Decision Rules (Tests), §Test & Import Maintenance; references/testing.md (except Redis Mock → guardrail-redis).
