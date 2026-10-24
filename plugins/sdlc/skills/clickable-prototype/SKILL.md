---
name: clickable-prototype
description: >
  Optional SDLC phase 3a: turn the approved spec into a clickable UX prototype as a claude.ai Design
  artifact before any production code is written, share it with stakeholders for comments, and
  hand the approved design back to Claude Code to drive generation. Two routes — design it yourself
  in Claude Desktop / claude.ai with the design skills (route A) or let Claude Code build and
  publish the prototype (route B); both end in the same hand-off. Use when the user wants a
  prototype, mock-up, clickable demo, UX model or design review, or runs /sdlc:prototype.
---

# Clickable prototype (optional phase 3a)

Position in the flow: **after** spec (phase 1) and threat model + UX review (phase 2), **before** decomposition (phase 4). The phase is optional; the user chooses it per feature (or once per project as an ADR, area `design-process`).

## Step 1 — Design brief (always, by Claude Code)
Write `docs/design/<feature>-brief.md` so the prototype can be made anywhere without this conversation:
- Goal and personas (from the spec and `docs/memory/domain/`), the top 3 user journeys.
- **Screen inventory**: every screen/state with its purpose, primary action, data shown, and states (loading, empty, error, success).
- **Flow map**: which action leads to which screen (this is what makes the prototype clickable).
- Acceptance criteria that are visible in the UI (copy that must be literal, validations, permissions per role).
- Design direction: the design-system ADR and `packages/tokens/tokens.json` if they exist; otherwise "propose 3 directions" (ui-ux-pro-max) and the anti-generic-AI rules from `guardrail-tailwind`.
- Breakpoints: mobile 390 px, tablet 820 px, desktop 1440 px; accessibility: WCAG 2.2 AA.
- What is out of scope for the prototype (real data, auth, integrations).

## Step 2 — Make the prototype

### Route A — you design in Claude Desktop / claude.ai
1. Open Claude Desktop (or claude.ai) in a normal chat, attach or paste the brief, and ask for a clickable prototype as a **Design** artifact (canvas with artboards per screen, links between them). Optionally first create a **Design System** artifact from the chosen direction so every screen uses the same tokens.
2. Iterate there with the design skills available in that environment (frontend-design, ui-ux-pro-max when installed, theme-factory).
3. Share the artifact link with the people who should review it; they comment directly on the artifact.
4. When it is ready, give the artifact link to Claude Code (`/sdlc:prototype <feature> --import <link>`).

### Optional — explore variants first (gstack `/design-shotgun`)
Before committing to one direction, run `/design-shotgun` on the two or three key screens: it generates several variants on a comparison board and collects structured feedback. The chosen variant feeds route A or B.

### Route B — Claude Code builds it
1. Claude Code starts a Design artifact from the account's **Design** type (Artifact tool: `quickstart` with intent `design`, then publish with the returned `type_url` and a title like `<Project> — <feature> prototype`), and fills one artboard per screen from the brief, with links following the flow map.
2. Uses `ui-designer` (design direction, tokens) and `frontend-design`; `ux-critic` reviews the first version before it is shared.
3. Claude Code returns the private link; the user decides with whom to share it. Claude Code watches the artifact for comments.

## Step 3 — Review round (both routes)
- Reviewers comment on the artifact; Claude Code reads the threads (ArtifactComments) and answers questions there when asked to.
- `ux-critic` and `ui-designer` review the prototype per persona and breakpoint; `security-architect` checks that sensitive data and destructive actions are shown correctly.
- Changes are made in the prototype (route A: by you in Desktop; route B: by Claude Code, republishing the same artifact) until the user approves.

## Step 4 — Hand-off to generation (by Claude Code)
1. Read the final artifact version (Artifact `read`) and all comment threads.
2. The `moderator` triages every comment into: applied in prototype · **spec change** (new/changed acceptance criterion) · **token change** (design-tokens-bridge) · open question (decision-gate) · rejected (with reason).
3. Write the outcome:
   - `docs/design/<feature>-handoff.md`: artifact URL + version, screen inventory with final states, flow map, extracted copy, component list (reusable components across screens), deviations from the brief.
   - Spec updated; tokens updated; ADR `design: <feature> prototype approved` (area `design`, links the artifact version).
4. Continue with phase 4: `spec-decomposition` creates UI units per component/screen from the hand-off; every flow in the flow map becomes a Playwright journey (and a Maestro flow on mobile).

## Rules
- The prototype is the **visual and behavioural reference**, not production code: production components are built test-first from spec + tokens, following the guardrails. Copying prototype markup is not allowed; reusing its structure and copy is.
- Never put real personal data or secrets in a prototype; use realistic fake data.
- Sharing is the user's decision; Claude Code never shares an artifact or adds viewers on its own.
- A later visual change after approval goes through a new prototype version and a superseding design ADR.
