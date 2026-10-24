# Externe onderdelen en licenties

Regel van deze kit: **alleen gratis open-source onderdelen met een controleerbare licentie.** Gecontroleerd op 2026-10-24 via de GitHub-API en de README's.

## Meegeleverd in deze repo (gekopieerd)

| Skill | Bron | Licentie |
|---|---|---|
| archify | tt-a1i (Archify) | MIT — zie `plugins/sdlc-core/skills/archify/LICENSE` + `THIRD_PARTY_NOTICES.md` |
| helm-chart-builder | alirezarezvani/claude-skills | MIT (frontmatter van de skill) |
| karpathy-guidelines | community | MIT (frontmatter van de skill) |
| graphify (graphify-windows) | Windows-variant uit Ignite.io; upstream-licentie nog te bevestigen vóór publiek maken van deze repo | — |
| web-design-guidelines, react-native-skills | vercel-labs/agent-skills @ 063bee9 (geen Claude-marketplace, daarom gevendord; zie `NOTICE.md` per skill). Let op: web-design-guidelines haalt bij elke review de regels op van raw.githubusercontent.com/vercel-labs/web-interface-guidelines (MIT) | MIT |
| security-reviewer, blackbox-pentest, guardrail-llm (ex coding-guardrail), monitoring-alerting-expert | eigen skills uit Ignite.io | eigen werk |

## Per project ingeschakeld (niet gekopieerd; via plugin-marketplaces in `.claude/settings.json` van de template)

| Plugin/skill | Repo | Licentie | Gebruik |
|---|---|---|---|
| superpowers | obra/superpowers (+ obra/superpowers-marketplace) | MIT | ruggengraat SDLC |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | MIT | design-system (fase 3); alleen `ui-ux-pro-max` + `design-system` gebruiken |
| frontend-design | anthropics/claude-plugins-official | Apache-2.0 | esthetiek tijdens bouwen |
| expo | expo/skills | MIT | Expo Router, EAS |
| Playwright MCP | microsoft/playwright-mcp | Apache-2.0 | browser-automatisering |

## Afgewezen

| Skill | Reden |
|---|---|
| tovimx/maestro-mobile-testing-skill | geen licentie, geen README → vervangen door eigen `guardrail-maestro` |
| Impeccable | overlapt met frontend-design (bewuste keuze, kan later) |
