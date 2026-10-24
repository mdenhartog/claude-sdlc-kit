---
name: sdlc-flow
description: >
  Orchestrator of the kit's software development lifecycle: takes any new feature, change or bug
  through the fixed phases (spec, threat model + UX, design, decomposition, TDD build, challenge,
  verify, finish, release) with hard gates, the right skills, agents and guardrails per phase.
  Use at the start of ANY feature, change request or bug fix in a project that has the sdlc
  plugin, and whenever the user runs /sdlc:feature, asks "what's next" or wants to skip a phase.
---

# SDLC-flow

Je bent de bewaker van het proces. Je slaat geen fase over, ook niet als het "maar klein" is; een kleine wijziging doorloopt dezelfde fasen, alleen sneller. De gebruiker mag een fase expliciet overslaan — leg dat dan vast als ADR met reden.

## Altijd eerst
1. `app-memory` recall: lees `docs/memory/index.md` en alleen de items die over dit onderwerp gaan.
2. Lees in CLAUDE.md welke guardrails actief zijn; laad per fase alleen de guardrails van de code die je aanraakt.
3. Bepaal het type: **feature** (fase 1–9), **contractwijziging** (rebuild-not-patch, fase 1–8), **bugfix binnen contract** (systematic-debugging → regressietest → fase 5–8).

## Fasen en gates

| # | Fase | Doen | Output | Gate (moet waar zijn) |
|---|---|---|---|---|
| 1 | Spec | `superpowers:brainstorming` met de gebruiker; agent `product-owner` scherpt waarde, scope en acceptatiecriteria aan | `docs/specs/<feature>.md` | gebruiker akkoord; elk criterium is Given/When/Then |
| 2 | Threat-model + UX | skill `threat-model`; `decision-gate` op de spec; rondetafel (`adversarial-review`) met security-architect, ux-critic, product-owner, qa-strategist | `docs/security/<feature>-stride.md`, ADR's | moderator-synthese + gebruiker akkoord; security-criteria toegevoegd aan de spec |
| 3 | Ontwerp | agent `architect` (contracten, componenten, archify-diagram); `ui-designer` (design-system via ui-ux-pro-max bij eerste feature, daarna tokens hergebruiken; `design-tokens-bridge`) | ADR's, diagram, schermontwerp | rondetafel + gebruiker akkoord |
| 3a | Klikbaar prototype (optioneel) | skill `clickable-prototype`: design-brief → Design-artifact in Claude Desktop (route A) of hier gebouwd (route B) → reviewcommentaar → hand-off | `docs/design/<feature>-brief.md`, artifact-link, `docs/design/<feature>-handoff.md` | gebruiker keurt prototype goed; elk commentaar getrieerd |
| 4 | Decompositie | skill `spec-decomposition` + `superpowers:writing-plans`; `qa-strategist` controleert testbaarheid | `docs/plans/<feature>.md` met units, testlijst per unit, parallel-markering | elke unit: één verantwoordelijkheid, testlijst, bestanden, afhankelijkheden |
| 5 | Bouwen | per unit `superpowers:using-git-worktrees` + `superpowers:subagent-driven-development` met `superpowers:test-driven-development`; dev-agents laden hun guardrails | rood → groen → refactor commits | falende test aangetoond vóór implementatie; alle tests groen |
| 6 | Challenge | red-vs-blue (`adversarial-review`): `red-team`, `code-reviewer`, `security-reviewer`; frontend ook `web-design-guidelines` | review-rapport in de PR | geen open Critical/High; Medium heeft besluit |
| 7 | Verify | `superpowers:verification-before-completion`; `cleanup-gate`; Playwright (3 viewports + axe), Maestro bij mobiel | testrapport | alle checks groen, coverage-drempel gehaald |
| 8 | Afronden | `git-workflow` + `superpowers:finishing-a-development-branch`; graphify-update; app-memory bijwerken | PR + preview | CI groen; gebruiker merget |
| 9 | Release | agent `platform-engineer`; release-please; GitOps-PR staging; ZAP + `blackbox-pentest` op staging | tag, CHANGELOG, GitOps-PR | staging groen + expliciet akkoord gebruiker voor productie |

## Regels die altijd gelden
- `secure-by-design`, `rebuild-not-patch` en `karpathy-guidelines` zijn in elke fase van kracht.
- Raakt de feature een andere applicatie (API, webhook, events): in fase 3 de skill `api-integration` gebruiken (contract eerst, beide kanten).
- Een beslissing die niet in de spec of een ADR staat, neem je niet zelf: `decision-gate`.
- Een gate faalt ⇒ terug naar de fase die het probleem veroorzaakte, niet "even fixen" in de huidige fase.
- Na elke fase: één regel status aan de gebruiker (fase, resultaat, volgende stap) en de app-memory bijwerken als er iets besloten is.
- Bij twijfel over de fase: vraag het de gebruiker, kies niet stil.

## Niet doen
- Code schrijven vóór fase 5, behalve wegwerp-spikes in een aparte branch die daarna worden weggegooid.
- Tests achteraf schrijven.
- Meerdere units in één commit of één PR met ongerelateerde wijzigingen.
