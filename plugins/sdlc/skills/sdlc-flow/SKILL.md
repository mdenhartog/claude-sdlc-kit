---
name: sdlc-flow
description: >
  Orchestrator of the kit's software development lifecycle: takes any new feature, change or bug
  through the fixed phases (spec, threat model + UX, design, optional clickable prototype,
  decomposition, TDD build, challenge, verify, finish, release) with hard gates, the right skills,
  agents and guardrails per phase. Use at the start of ANY feature, change request or bug fix in a
  project that has the sdlc plugin, and whenever the user runs /sdlc:feature, asks "what's next" or
  wants to skip a phase.
---

# SDLC flow

You guard the process. You never skip a phase, not even when the change is "small"; a small change goes through the same phases, only faster. The user may explicitly skip a phase — record that as an ADR with the reason.

## Always first
0. No `setup` block in `.sdlc/project.json` yet ⇒ run `project-setup` first. Otherwise follow `docs/memory/components/work-routing.md`: specs, stories and progress go where the project chose (repo docs, Claude Docs, Jira Software, Jira Product Discovery); ADRs, threat models and validation always stay in the repo.
1. `app-memory` recall: read `docs/memory/index.md` and only the items about this topic.
2. Read which guardrails are active in CLAUDE.md; per phase load only the guardrails for the code you touch.
3. Determine the type: **feature** (phases 1–9), **contract change** (rebuild-not-patch, phases 1–8), **bug fix within the contract** (systematic-debugging → regression test → phases 5–8).

## Phases and gates

| # | Phase | Do | Output | Gate (must be true) |
|---|---|---|---|---|
| 1 | Spec | `superpowers:brainstorming` with the user (optionally gstack `/office-hours` first); agent `product-owner` and gstack `/plan-ceo-review` sharpen value, scope and acceptance criteria | `docs/specs/<feature>.md` | user approves; every criterion is Given/When/Then |
| 2 | Threat model + UX | skill `threat-model`; `decision-gate` on the spec; round table (`adversarial-review`) with security-architect, ux-critic, product-owner, qa-strategist | `docs/security/<feature>-stride.md`, ADRs | moderator synthesis + user approves; security criteria added to the spec |
| 3 | Design | agent `architect` (contracts, components, archify diagram); `ui-designer` (design system via gstack `/design-consultation` + ui-ux-pro-max on the first feature, afterwards reuse tokens; `design-tokens-bridge`); gstack `/plan-design-review` joins the round table | ADRs, diagram, screen design | round table + user approves |
| 3a | Clickable prototype (optional) | skill `clickable-prototype`: design brief → Design artifact in Claude Desktop (route A) or built here (route B) → review comments → hand-off | `docs/design/<feature>-brief.md`, artifact link, `docs/design/<feature>-handoff.md` | user approves the prototype; every comment triaged |
| 4 | Decomposition | skill `spec-decomposition` + `superpowers:writing-plans`; `qa-strategist` checks testability | `docs/plans/<feature>.md` with units, test list per unit, parallel markers | every unit: one responsibility, test list, files, dependencies |
| 5 | Build | per unit `superpowers:using-git-worktrees` + `superpowers:subagent-driven-development` with `superpowers:test-driven-development`; dev agents load their guardrails | red → green → refactor commits | failing test shown before implementation; all tests green |
| 6 | Challenge | red-vs-blue (`adversarial-review`): `red-team`, `code-reviewer`, `security-reviewer`, gstack `/cso`; frontend also `web-design-guidelines` | review report in the PR | no open Critical/High; every Medium has a decision |
| 7 | Verify | `superpowers:verification-before-completion`; `cleanup-gate`; Playwright (3 viewports + axe), Maestro for mobile; gstack `/design-review` for UI changes | test report | all checks green, coverage threshold met |
| 8 | Finish | `git-workflow` + `superpowers:finishing-a-development-branch`; graphify update; update app-memory | PR + preview | CI green; the user merges |
| 9 | Release | agent `platform-engineer`; release-please; GitOps PR to staging; ZAP + `blackbox-pentest` on staging | tag, CHANGELOG, GitOps PR | staging green + explicit user approval for production |

## External skills in the flow
**gstack** (garrytan/gstack, MIT) is installed globally and pinned with `scripts/install-gstack.ps1`; the flow uses only this selection:
| Phase | gstack skill | Role |
|---|---|---|
| 1 Spec | `/office-hours` | reframes the idea with forcing questions before the spec is written |
| 1 Spec | `/plan-ceo-review` | challenges scope and ambition; its findings go to the product-owner and moderator |
| 3 Design | `/design-consultation` | researches the landscape and proposes the design system (with ui-ux-pro-max as data source) |
| 3 Design | `/plan-design-review` | designer's-eye review of the plan and screens; part of the round table |
| 3a Prototype | `/design-shotgun` | several visual variants of key screens side by side before choosing a direction |
| 6 Challenge | `/cso` | extra security voice next to red-team and security-reviewer |
| 7 Verify | `/design-review` | visual audit (inconsistency, hierarchy, AI-slop patterns); fixes go through frontend-dev with tests |

Not used from gstack (the kit covers these, and two backbones would conflict): `/ship`, `/land-and-deploy`, `/review`, `/qa`, `/investigate`, `/autoplan`, the browser rule "use /browse for all browsing", team mode and auto-upgrades.

**Claude HUD** (jarrodwatts/claude-hud, pinned in `.claude/settings.json`) shows context use, active tools, running agents and todos in the status line during every session; `/sdlc:init` asks the user to run `/claude-hud:setup` once.

## Rules that always apply
- `secure-by-design`, `rebuild-not-patch` and `karpathy-guidelines` apply in every phase.
- When the feature touches another application (API, webhook, events): use the skill `api-integration` in phase 3 (contract first, both sides).
- When the feature is GxP relevant (decision-gate area `gxp`): run the `gamp5-validation` track alongside every phase — URS in phase 1, risk assessment in phase 2, scenarios in phase 4, automated evidence in phases 5/7, the validation package in phase 8 and IQ/OQ/PQ + QA approval in phase 9. Add `validation-lead` to the round tables.
- A decision that is not in the spec or an ADR is not yours to make: `decision-gate`.
- A gate fails ⇒ go back to the phase that caused the problem, do not "quickly fix" it in the current phase.
- After every phase: one status line to the user (phase, result, next step) and update app-memory when something was decided.
- When in doubt about the phase: ask the user, do not choose silently.

## Never
- Write code before phase 5, except throw-away spikes on a separate branch that are deleted afterwards.
- Write tests afterwards.
- Put several units in one commit, or unrelated changes in one PR.
