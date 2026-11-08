---
name: signals
description: Phase 10 (Learn) — collect and triage production signals and continuous-eval results, turn actionable ones into new intents, and write postmortems for incidents.
argument-hint: "[source or signal id; empty = all configured sources]"
disable-model-invocation: true
---
Run the skill `production-signals` for: $ARGUMENTS

1. Read the configured sources (read-only) and the latest continuous-eval results.
2. Write or update `docs/signals/SIG-nnn-*.md` per signal (facts only, no personal data).
   Signals that are bugs in the released version go to the bug agent (`/sdlc:bugs`, skill `bug-loop`) when the project has it switched on.
3. Triage with the user: new intent (`docs/intent/INT-nnn`, written with the originator), accepted, or duplicate; critical/high first.
4. Incidents: draft the postmortem ADR.
5. Report: signals by severity, new intents, and what goes into the next `/sdlc:feature`.
