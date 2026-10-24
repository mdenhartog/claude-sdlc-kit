# Proposal: drill-down flow diagrams in the manual

Status: **built, 2026-10-24** — six detail diagrams (`docs/manual/diagrams/flow-*.workflow.json`) plus the updated overview; the phase explorer opens them with a breadcrumb and deep links `#flow/<id>` or `#flow/<phase>`; `build-manual.mjs` fails when a phase has no diagram.

## Problem
The current SDLC diagram is too high-level. In particular the build phase is not visible as the separate process it is: units in worktrees, subagents, the TDD loop, and the critics (red-team, code-reviewer, security-reviewer, gstack `/cso`) that challenge the work before it converges.

## Wanted
1. **Level 0 — overview**: the whole flow from idea to production, with the build phase visible as its own block.
2. **Level 1 — click a phase** to open its internal flow, exactly as the skills define it. At minimum:
   - **Spec**: brainstorming → office-hours / plan-ceo-review → product-owner → user approval → routing (repo / Claude Docs / Jira / Product Discovery).
   - **Threat model + UX**: STRIDE → decision gate → round table (5 reviewers in parallel) → moderator → approval.
   - **Design (+3a prototype)**: architect + contracts → design-consultation / ui-ux-pro-max → tokens → optional Claude Design prototype with comment triage.
   - **Build**: plan units → parallel worktrees → per unit: failing test → minimal code → refactor → commit, with the TDD-guard and git-guard hooks → red vs blue (critics in parallel) → finding = failing test → back into the loop (max 3 rounds) → moderator.
   - **Verify / PR / Release**: every check, preview, merge queue, staging, approval, production.
   - **GAMP 5 track**: URS → risk → scenarios → evidence run → package → QA.
3. A way back to the overview from every detail view (breadcrumb), and deep links (`#flow/build`).

## Approach
- One archify diagram per phase (workflow type, validated with `deliver`), generated next to the overview diagram in `docs/manual/diagrams/`.
- The phase explorer in the manual shows the matching detail diagram below the phase cards; the overview diagram links each phase to its detail.
- Diagram content is derived from the skills (`sdlc-flow`, `adversarial-review`, `git-workflow`, `gamp5-validation`), so changing a skill means updating its diagram spec; `build-manual.mjs` checks that every phase has a detail diagram.

## Done when
- Every phase has a validated detail diagram (0 errors), the build phase shows the TDD loop and the critics explicitly, and the manual's phase explorer opens it on click — checked on desktop and mobile.
