---
name: cleanup-gate
description: >
  Quality gate run before a change is considered done: dead code, unused dependencies and exports,
  complexity and function-size limits, duplication, single-responsibility violations, functions
  that do not do what their name or spec says, leftover TODOs and assumption markers, and memory/
  CLAUDE.md size budgets. Use in phase 7 of the SDLC, before opening a PR, and when the user asks
  for cleanup.
---

# Cleanup gate

## Automatic checks (all must be green)
| Check | Tool | Threshold |
|---|---|---|
| Dead Python code | `vulture --min-confidence 80` | 0 |
| Dead TS code, unused exports/deps | `knip` | 0 |
| Complexity Python | `ruff C90` (max 8), `xenon --max-absolute B` | no violations |
| Complexity JS/TS | ESLint `complexity: 8`, `max-lines-per-function: 60`, `max-depth: 3` | no violations |
| Duplication | `jscpd --threshold 3` | ≤ 3 % |
| Commented-out code | ruff `ERA`, ESLint `no-warning-comments` on `TODO`/`FIXME` without issue | 0 |
| Assumptions | grep `// ASSUMPTION:` / `# ASSUMPTION:` | 0 open, or each with a decision |
| Unused dependencies | `deptry` (Python), `knip` (JS) | 0 |
| Artefact chain | intent → spec → plan → review record linked by frontmatter; commits carry `Refs: INT-nnn` | complete for the feature |
| Documentation | `node scripts/docs.mjs check` + `uv run python -m app.export_openapi --check` | README, API reference, user-guide page of the feature current, no broken links |
| Architecture | `node scripts/architecture.mjs check` | model valid, every code folder in a component, no import outside `dependsOn`, overview current |
| Memory budget | root `CLAUDE.md` ≤ 60 lines; `docs/memory/index.md` one line per item | within budget |

## Manual review (code-reviewer agent)
- **Does every function do what its name and spec say — and nothing more?** If not, this is not cleanup but a contract problem ⇒ `rebuild-not-patch`.
- One responsibility per function/component/module.
- No bolted-on flags/optional parameters (see rebuild-not-patch).
- Names use the domain language of the spec.
- No orphaned tests, fixtures, mocks, routes, feature flags, migrations without a model.

## Outcome
A report in the PR: per check green/red, per manual finding: location, problem, action (delete / rebuild / accept with ADR). Red ⇒ do not go to phase 8.
