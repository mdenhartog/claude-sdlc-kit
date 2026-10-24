---
name: adversarial-review
description: >
  Protocol for challenging work from several sides and converging on one better decision: the
  round table (independent parallel reviews by product-owner, architect, security-architect,
  ux-critic and qa-strategist, synthesised by a moderator) for specs and designs, and red-vs-blue
  rounds (red-team, code-reviewer, security-reviewer against the developer) for code and security.
  Use at the gates of SDLC phases 2, 3 and 6, for new guardrails, and when the user wants
  something challenged.
---

# Adversarial review

## A. Rondetafel (fase 2 en 3, nieuwe guardrails)
1. **Pakket samenstellen**: het artefact (spec/ontwerp/guardrail) + alleen de relevante memory-items. Geen eerdere reviews meesturen.
2. **Parallel en onafhankelijk**: start de reviewers tegelijk als subagents; ze zien elkaars output niet.
   - `product-owner` — waarde, scope, ontbrekende criteria
   - `architect` — grenzen, contracten, koppeling, schaalbaarheid, ADR-conflicten
   - `security-architect` — STRIDE, ASVS/MASVS, privacy
   - `ux-critic` — echte gebruiker, flows, a11y, "gebruikt iemand dit echt?"
   - `qa-strategist` — testbaarheid, randgevallen, testpiramide
3. Elke reviewer levert: **max. 7 bevindingen**, elk met ernst (blocker/major/minor), onderbouwing, concreet voorstel.
4. **Moderator** synthetiseert:
   - consensus (meerdere reviewers zelfde punt)
   - conflicten (reviewers spreken elkaar tegen) → afweging + aanbeveling
   - open vragen → `decision-gate` naar de gebruiker
   - resultaat: aangepast artefact + ADR(s) voor de besluiten
5. **Gebruiker keurt goed**; daarna pas volgende fase.

## B. Red-vs-blue (fase 6, security-gevoelige wijzigingen)
1. **Blue** (dev-agent) levert de unit/feature met groene tests.
2. **Red** valt parallel aan:
   - `red-team` — misbruikscenario's, aanvalspaden, randgevallen, race conditions, business-logic.
   - `security-reviewer` — statische analyse, CVE's, dead code (SEC/CVE/DEAD-rapport).
   - `code-reviewer` — correctheid, single responsibility, rebuild-regel, guardrails.
3. Elke geldige bevinding wordt eerst een **falende test** die het probleem reproduceert; blue fixt via TDD.
4. Maximaal **3 rondes**. Daarna beslist de moderator: oplossen, accepteren (ADR, gebruiker akkoord) of terug naar ontwerp.
5. Gate: geen open Critical/High.

## Regels
- Reviewers zijn read-only; alleen blue wijzigt code.
- Bevindingen zonder onderbouwing of zonder concreet voorstel tellen niet.
- De moderator kiest geen kant op autoriteit maar op argumenten en het threat-model.
