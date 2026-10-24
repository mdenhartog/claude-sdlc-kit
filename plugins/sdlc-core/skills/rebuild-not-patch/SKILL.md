---
name: rebuild-not-patch
description: >
  Decision rule for changing existing code: when a function, component, endpoint or guardrail must
  change its contract or behaviour, rebuild it from a new unit spec and new tests and delete the
  old one, instead of bolting on flags, optional parameters or legacy branches. Bug fixes within
  the same contract may be fixed in place with a regression test. Use whenever existing code has
  to change, before editing it.
---

# Rebuild, niet bijplakken

## Beslisregel
```
Moet bestaande code veranderen?
├─ Gedrag blijft gelijk, het is een bug (code doet niet wat het contract zegt)
│    → systematic-debugging → regressietest die faalt → fix in place → groen
├─ Contract/gedrag verandert (andere input/output/fouten/side effects/verantwoordelijkheid)
│    → REBUILD
└─ Alleen interne structuur (refactor), tests ongewijzigd groen
     → refactor in place
```
Twijfel = contractwijziging.

## Rebuild-stappen
1. **Impact-analyse** — wie gebruikt dit? graphify-query (callers/imports) + grep; noteer alle aanroepers.
2. **Nieuwe unit-spec** volgens `spec-decomposition` (nieuw contract, nieuwe criteria). Grote wijziging ⇒ eerst door fase 1–3 (ADR).
3. **Nieuwe tests** voor het nieuwe contract — rood.
4. **Nieuwe implementatie** naast de oude (nieuwe naam als het contract anders is) — groen.
5. **Aanroepers migreren** naar de nieuwe unit, elk met eigen test.
6. **Oude unit + oude tests verwijderen** in dezelfde PR. Niets laten staan "voor de zekerheid".
7. `cleanup-gate` draaien: geen dode code, geen ongebruikte imports, geen verweesde tests.
8. Memory: ADR met `supersedes` als het contract gedocumenteerd was.

## Verboden patronen (signalen van bijplakken)
- Nieuwe booleans/flags of optionele parameters die het gedrag omschakelen (`legacy=True`, `mode="v2"`).
- `if old_behaviour:`-takken, `_v2`-functies naast `_v1` die beide blijven bestaan.
- Functie die meer gaat doen dan de naam zegt.
- Tests aanpassen zodat ze het nieuwe gedrag "ook" accepteren.
- Uitgecommentarieerde oude code.

## Uitzondering
Een publiek API-contract met externe afnemers: nieuwe versie (`/v2`) naast de oude, met een ADR en een einddatum waarop de oude **verwijderd** wordt.
