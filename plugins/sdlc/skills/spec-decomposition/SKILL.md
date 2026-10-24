---
name: spec-decomposition
description: >
  Breaks an approved spec into epics, features and small single-responsibility units, each with
  Given/When/Then acceptance criteria that map 1-to-1 to tests, the files it touches, its
  dependencies and whether it can be built in parallel. Use in phase 4 of the SDLC, before
  writing a plan or any code, and whenever a unit turns out too big during building.
---

# Spec-decompositie

## Niveaus
**Epic** (gebruikersdoel) → **Feature** (afleverbaar stuk met eigen PR) → **Unit** (één functie/component/endpoint met één verantwoordelijkheid, te bouwen in ≤ ~2 uur TDD).

## Een goede unit
- Doet precies één ding; de naam zegt wat (`calculate_invoice_total`, `InvoiceTotalCard`), geen "en".
- Heeft een **contract**: input, output, fouten, side effects — expliciet opgeschreven.
- Heeft 3–10 acceptatiecriteria in Given/When/Then, verdeeld over: happy path, fouten, randgevallen, security (uit het threat-model), a11y (bij UI).
- Elk criterium wordt één (of enkele) test(s) met dezelfde naam: `test_given_x_when_y_then_z`.
- Raakt een beperkte, benoemde set bestanden.

## Werkwijze
1. Lees de spec, het threat-model en de ADR's (via app-memory, alleen relevante items).
2. Splits per laag langs het contract: API-contract (OpenAPI) eerst, daarna backend-units, API-client, frontend-units, mobiele units, e2e-reis.
3. Bepaal afhankelijkheden; units zonder gedeelde bestanden en zonder elkaars resultaat krijgen `parallel: yes`.
4. Markeer per unit welke guardrails gelden.
5. Laat `qa-strategist` de testbaarheid en de dekking van de criteria challengen.
6. Schrijf het resultaat in `docs/plans/<feature>.md` in onderstaand formaat en geef het aan `superpowers:writing-plans`.

## Formaat per unit
```markdown
### U-<feature>-<nn>: <naam>
- Laag: backend | web | mobiel | infra
- Contract: <signatuur / endpoint / props>
- Bestanden: <paden>
- Afhankelijk van: <unit-ids of —>
- Parallel: yes | no
- Guardrails: guardrail-fastapi, guardrail-pytest, …
- Criteria:
  1. Given … When … Then …   (type: happy | error | edge | security | a11y)
```

## Signalen dat een unit te groot is
Meer dan 10 criteria · meer dan ~5 bestanden · "en" in de naam · meerdere redenen om te wijzigen · tijdens bouwen > 2 uur. ⇒ Opnieuw splitsen, plan bijwerken.
