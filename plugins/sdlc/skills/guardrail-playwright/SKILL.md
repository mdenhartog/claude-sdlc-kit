---
name: guardrail-playwright
description: >
  Testing guardrail for end-to-end tests with Playwright (web app and Capacitor webview): critical
  user journeys, responsive viewports, accessibility scans, visual snapshots, stable selectors,
  auth setup and running against prod-like containers or PR previews. Load when writing, reviewing
  or debugging e2e tests in a project whose CLAUDE.md lists guardrail-playwright as active.
---

# Guardrail: Playwright (e2e)

## MUST
- E2E dekt **kritieke gebruikersreizen** uit de spec (niet elke unit — dat doen unit-tests).
- Projecten voor drie viewports: `mobile` (bv. Pixel/iPhone device), `tablet`, `desktop`; elke reis draait op alle drie.
- Selectors: `getByRole`/`getByLabel`/`getByText`; `data-testid` alleen als laatste redmiddel.
- Auth via `storageState` uit een setup-project met **testaccounts** uit seed/fixtures — nooit echte credentials.
- `@axe-core/playwright` scan op elke pagina in een reis; 0 serious/critical violations.
- Visuele snapshots per viewport voor kernschermen; drempel en update alleen via review.
- Web-first assertions (`await expect(locator).toBeVisible()`), geen `waitForTimeout`.
- Draait in CI tegen `docker compose --profile prod-like` of de PR-preview-URL; traces en video bij falen als artifact.
- Security-checks in e2e: response-headers (CSP, HSTS), geen tokens in `localStorage`, logout invalideert sessie.

## NEVER
- Tests afhankelijk van volgorde of gedeelde data tussen tests.
- Productie-URL's of productiedata.
- `force: true` klikken om flakiness te maskeren.

## Playwright MCP
- Tijdens ontwikkeling gebruikt de agent de Playwright MCP om de app echt te bedienen en screenshots per viewport te maken voor de ui-designer/ux-critic-review; bevindingen worden vastgelegd als test.

## Automatische check
- `playwright test` in CI (sharded), `--reporter=html` artifact; flaky-detectie via `retries: 1` + rapportage (een retry die slaagt telt als waarschuwing).

## Bron
Nieuw (kit).
