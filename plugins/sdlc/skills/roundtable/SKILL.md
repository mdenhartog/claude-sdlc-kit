---
name: roundtable
description: Run an independent parallel round-table review (product-owner, architect, security-architect, ux-critic, qa-strategist) on a spec, design, contract or guardrail, then a moderator synthesis.
argument-hint: "<path to spec/design/contract/guardrail>"
disable-model-invocation: true
---
Run part A of the skill `adversarial-review` on: $ARGUMENTS

1. Assemble the review package (artefact + only relevant memory items).
2. Start the five reviewers **in parallel** as subagents (product-owner, architect, security-architect, ux-critic, qa-strategist); they do not get each other's output. For GxP-relevant artefacts also `validation-lead`.
3. Give all findings to the `moderator`.
4. Show the synthesis to the user; open questions via the `decision-gate`; record decisions with `app-memory`.
