---
name: bugs
description: Phase 10 (Learn) bug agent — find bugs in the released version, register them, reproduce them as a failing test and fix them through Define, Design, Build and Ship up to a pull request.
argument-hint: "[watch | triage | fix SIG-nnn | status; empty = a full sweep]"
disable-model-invocation: true
---
Run the skill `bug-loop` (agent `bug-agent`) for: $ARGUMENTS

Read `setup.bugAgent` in `.sdlc/project.json` first. Mode `off`: say so and stop.

- **empty / watch**: detect (read-only), register new bugs (`docs/signals/SIG-nnn`, `kind: bug`, plus the tracker item), triage them, then — in mode `fix` — work them in order of severity within the attempt budget.
- **triage**: only detect, register and triage; report the list by severity and class.
- **fix SIG-nnn**: reproduce that bug as a failing test, then take it through the stages to a pull request. Refuse when the bug is in a class the bug agent never fixes alone; say why and what to do instead.
- **status**: bugs by status (`new`, `reproduced`, `fixing`, `pr-open`, `released`, `verified`, `escalated`), open fix pull requests against the limit, and what waits for a person.

Finish with: bugs found, bugs registered, fixes in review, and what needs a human decision.
