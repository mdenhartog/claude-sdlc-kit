---
name: cleanup-gate
description: >
  Quality gate run before a change is considered done: dead code, unused dependencies and exports,
  complexity and function-size limits, duplication, single-responsibility violations, functions
  that do not do what their name or spec says, leftover TODOs and assumption markers, and memory/
  CLAUDE.md size budgets. Use in phase 7 of the SDLC, before opening a PR, and when the user asks
  for cleanup.
---

# Cleanup-gate

## Automatische checks (moeten allemaal groen)
| Check | Tool | Drempel |
|---|---|---|
| Dode Python-code | `vulture --min-confidence 80` | 0 |
| Dode TS-code, ongebruikte exports/deps | `knip` | 0 |
| Complexiteit Python | `ruff C90` (max 8), `xenon --max-absolute B` | geen overschrijding |
| Complexiteit TS | ESLint `complexity: 8`, `max-lines-per-function: 60`, `max-depth: 3` | geen overschrijding |
| Duplicatie | `jscpd --threshold 3` | ≤ 3 % |
| Uitgecommentarieerde code | ruff `ERA`, ESLint `no-warning-comments` op `TODO`/`FIXME` zonder issue | 0 |
| Aannames | grep `// ASSUMPTION:` / `# ASSUMPTION:` | 0 open of elk met besluit |
| Ongebruikte dependencies | `deptry` (Python), `knip` (JS) | 0 |
| Memory-budget | root `CLAUDE.md` ≤ 60 regels; `docs/memory/index.md` 1 regel per item | binnen budget |

## Handmatige review (code-reviewer-agent)
- **Doet elke functie wat haar naam en spec zeggen — en niets meer?** Zo niet: dit is geen cleanup maar een contractprobleem ⇒ `rebuild-not-patch`.
- Eén verantwoordelijkheid per functie/component/module.
- Geen bijgeplakte flags/optionele parameters (zie rebuild-not-patch).
- Namen zijn domeintaal uit de spec.
- Geen verweesde tests, fixtures, mocks, routes, feature flags, migraties-zonder-model.

## Uitkomst
Rapport in de PR: per check groen/rood, per handmatige bevinding: locatie, probleem, actie (verwijderen / rebuild / accepteren met ADR). Rood ⇒ niet naar fase 8.
