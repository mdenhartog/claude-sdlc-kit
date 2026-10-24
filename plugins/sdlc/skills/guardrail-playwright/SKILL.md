---
name: guardrail-playwright
description: >
  Testing guardrail for end-to-end tests with Playwright (web app and Capacitor webview): critical
  user journeys, responsive viewports, accessibility scans, visual snapshots, stable selectors,
  auth setup, evidence capture for GAMP 5 scenarios, and running against prod-like containers or
  PR previews. Load when writing, reviewing or debugging e2e tests in a project whose CLAUDE.md
  lists guardrail-playwright as active.
---

# Guardrail: Playwright (e2e)

## MUST
- E2E covers the **critical user journeys** from the spec and every flow of an approved prototype (not every unit — unit tests do that).
- Projects for three viewports: `mobile` (Pixel 7), `tablet` (Galaxy Tab S9), `desktop` (1440×900); every journey runs on all three.
- Selectors: `getByRole`/`getByLabel`/`getByText`; `data-testid` only as a last resort.
- Auth via `storageState` from a setup project with **test accounts** from seed/fixtures — never real credentials.
- `@axe-core/playwright` scan on every page in a journey; 0 serious/critical violations.
- Visual snapshots per viewport for key screens; threshold and updates only via review.
- Web-first assertions (`await expect(locator).toBeVisible()`), no `waitForTimeout`.
- Runs in CI against `docker compose --profile prod-like` or the PR preview URL (`E2E_BASE_URL`); traces and video on failure as artifacts.
- Security checks in e2e: response headers (CSP, nosniff, Referrer-Policy), no tokens in `localStorage`, logout invalidates the session.
- **GAMP 5 scenarios** (when the feature is GxP-relevant) use the `gxp` fixture from `e2e/gxp/` so every step produces evidence (see skill `gamp5-validation`).

## NEVER
- Tests that depend on order or on data shared between tests.
- Production URLs or production data.
- `force: true` clicks to hide flakiness.

## Playwright MCP
- During development the agent uses the Playwright MCP to drive the real app and take screenshots per viewport for the ui-designer/ux-critic review; findings are captured as tests.

## Automatic check
- `playwright test` in CI (sharded), HTML report as an artifact; flaky detection via `retries: 1` + reporting (a retry that passes counts as a warning).

## Source
New (kit).
