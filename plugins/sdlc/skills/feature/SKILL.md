---
name: feature
description: Start or continue a feature through the full SDLC (spec → threat model → design → optional prototype → units → TDD → challenge → verify → PR).
argument-hint: "<feature name or short description>"
---
Take the feature "$ARGUMENTS" through the process with the skill `sdlc-flow`.

- If `docs/specs/<feature>.md` or `docs/plans/<feature>/` (older projects: `docs/plans/<feature>.md`) already exists: determine the phase the feature is in (using the gates) and continue there. Say in one line which phase and why.
- New: start at phase 0 — with `/sdlc:intent` (skill `intent`) the originator writes `docs/intent/INT-nnn-<slug>.md` in their own words; a confirmed intent already exists ⇒ use it — then phase 1 with `superpowers:brainstorming`.
- Recall via `app-memory` first (relevant items only).
- GxP-relevant feature (per the spec or an ADR): run the `gamp5-validation` track alongside the phases.
- After every phase: one status line, and wait for approval where the gate requires it.
