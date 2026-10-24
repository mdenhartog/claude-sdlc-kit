# Third-party components and licences

Rule of this kit: **only free open-source components with a verifiable licence.** Checked on 2026-10-24 via the GitHub API and the READMEs.

## Shipped in this repository (copied)

| Skill | Source | Licence |
|---|---|---|
| archify | tt-a1i (Archify) | MIT — see `plugins/sdlc/skills/archify/LICENSE` + `THIRD_PARTY_NOTICES.md` |
| helm-chart-builder | alirezarezvani/claude-skills | MIT (skill frontmatter) |
| karpathy-guidelines | community | MIT (skill frontmatter) |
| graphify (graphify-windows) | Windows variant from Ignite.io; upstream licence still to be confirmed before this repository is made public | — |
| web-design-guidelines, react-native-skills | vercel-labs/agent-skills @ 063bee9 (no Claude marketplace, therefore vendored; see `NOTICE.md` per skill). Note: web-design-guidelines fetches its rules from raw.githubusercontent.com/vercel-labs/web-interface-guidelines (MIT) at every review | MIT |
| security-reviewer, blackbox-pentest, guardrail-llm (formerly coding-guardrail), monitoring-alerting-expert, integration-expert | own skills from Ignite.io | own work |

## Enabled per project (not copied; via plugin marketplaces in the template's `.claude/settings.json`)

| Plugin/skill | Repository | Licence | Use |
|---|---|---|---|
| superpowers | obra/superpowers (+ obra/superpowers-marketplace) | MIT | SDLC backbone |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | MIT | design system (phase 3); use only `ui-ux-pro-max` + `design-system` |
| frontend-design | anthropics/claude-plugins-official | Apache-2.0 | aesthetics while building |
| expo | expo/skills | MIT | Expo Router, EAS |
| Playwright MCP | microsoft/playwright-mcp | Apache-2.0 | browser automation |

## Added to generated projects by the scaffolder (latest compatible versions)
Besides the stack itself (FastAPI, React, Vite, Tailwind, Playwright, …), the GAMP 5 option adds `yaml` (eemeli/yaml, ISC, no dependencies) for reading the scenario files.

## Rejected

| Skill | Reason |
|---|---|
| tovimx/maestro-mobile-testing-skill | no licence, no README → replaced by the kit's own `guardrail-maestro` |
| Impeccable | overlaps with frontend-design (deliberate choice, can be added later) |

## Known accepted risks in generated projects
| Advisory | Where | Handling |
|---|---|---|
| GHSA-86w9-cpqp-85rv (node-forge ≤ 1.4.0, no patch) | Expo CLI tooling in Expo projects | mitigated, scoped and time-boxed via `.sdlc/accepted-advisories.json` + ADR-0003 (see `templates/optional/expo/`) |
