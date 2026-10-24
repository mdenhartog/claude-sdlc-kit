---
description: Run an independent parallel round-table review (product-owner, architect, security-architect, ux-critic, qa-strategist) on a spec, design or guardrail, then a moderator synthesis.
argument-hint: "<pad naar spec/ontwerp/guardrail>"
---

Voer deel A van de skill `adversarial-review` uit op: $ARGUMENTS

1. Stel het reviewpakket samen (artefact + alleen relevante memory-items).
2. Start de vijf reviewers **parallel** als subagents (product-owner, architect, security-architect, ux-critic, qa-strategist); ze krijgen elkaars output niet.
3. Geef alle bevindingen aan de `moderator`.
4. Toon de synthese aan de gebruiker; open vragen via `decision-gate`; leg besluiten vast met `app-memory`.
