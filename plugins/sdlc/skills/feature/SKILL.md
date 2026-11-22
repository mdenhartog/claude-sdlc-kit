---
name: feature
description: Start or continue a feature through the full SDLC (spec → threat model → design → optional prototype → units → TDD → challenge → verify → PR).
argument-hint: "<feature name or short description>"
---
Take the feature "$ARGUMENTS" through the process with the skill `sdlc-flow`.

- If `docs/specs/<feature>.md` or `docs/plans/<feature>/` (older projects: `docs/plans/<feature>.md`) already exists: determine the phase the feature is in (using the gates) and continue there. Say in one line which phase and why.
- Continuing in phase 5 or later: run `node scripts/feature.mjs start <feature>` first. It reuses the feature branch, and after a kit upgrade it moves unit branches of the older layout (a pull request and a CI run per unit) to `unit/…` branches that land in the feature branch. When it reports old unit branches on the remote, ask the user before `--close-old-prs`. A project without `scripts/feature.mjs` predates this: offer `/sdlc:upgrade` first.
- New: start at phase 0 — with `/sdlc:intent` (skill `intent`) the originator writes `docs/intent/INT-nnn-<slug>.md` in their own words; a confirmed intent already exists ⇒ use it — then phase 1 with `superpowers:brainstorming`.
- Recall via `app-memory` first (relevant items only).
- GxP-relevant feature (per the spec or an ADR): run the `gamp5-validation` track alongside the phases.
- After every phase: one status line, and wait for approval where the gate requires it.
