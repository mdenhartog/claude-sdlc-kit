---
name: app-memory
description: >
  Token-efficient project memory for decisions and knowledge about the app being built: a small
  index plus one file per ADR, component and domain topic, loaded on demand instead of a large
  CLAUDE.md. Covers recall (find and read only the 1-3 relevant items), write (new ADR + index
  line), supersede (decisions change by replacement, old ones archived) and audits of size and
  consistency. Use at the start of every task to recall, after every decision to write, and when
  the user asks what was decided or why.
---

# App-memory

## Structuur in het project
```
CLAUDE.md                    # ≤ 60 regels: stack, actieve guardrails (namen), laadregels, verwijzing naar index
apps/web/CLAUDE.md · apps/mobile/CLAUDE.md · backend/CLAUDE.md   # klein, alleen geladen bij werk in die map
.claude/rules/*.md           # regels met `paths:` frontmatter, alleen geladen bij matchende bestanden
docs/memory/
  index.md                   # één regel per item, geen inhoud
  decisions/ADR-NNNN-<slug>.md
  components/<component>.md
  domain/<onderwerp>.md
  archive/                   # vervangen items; staan NIET in de index
```

## Indexregel (exact dit formaat)
```
- ADR-0007 · IdP: Keycloak self-hosted · area:identity · tags:auth,sso · decisions/ADR-0007-idp-keycloak.md
```

## ADR-formaat
```markdown
---
id: ADR-0007
title: IdP: Keycloak self-hosted
status: accepted        # proposed | accepted | deferred | superseded
area: identity
tags: [auth, sso]
date: 2026-10-24
supersedes: ADR-0003    # optioneel
guardrails: [guardrail-oauth2-oidc, guardrail-jwt, guardrail-keycloak]
---
## Context        (2–5 zinnen)
## Besluit        (1–3 zinnen)
## Gevolgen       (opsomming: security, kosten, werk)
## Alternatieven  (één regel per afgewezen optie + reden)
```
Component-bestand: contract, afhankelijkheden, actieve guardrails, open punten. Domein-bestand: begrippen en regels uit de business.

## Recall (bij elke taak)
1. Lees `docs/memory/index.md` (klein).
2. Kies op `area`/`tags`/titel maximaal 3 relevante items; of gebruik een graphify-query als de index groot is.
3. Lees alleen die bestanden. **Nooit de hele map laden.**

## Write
- Na elk besluit (decision-gate, rondetafel, gebruiker): nieuw ADR met volgend nummer + indexregel.
- Na een nieuwe of gewijzigde component: component-bestand bijwerken (contract is leidend voor rebuild-not-patch).
- Kort en feitelijk; geen gesprekstranscripten.

## Supersede (besluiten wijzigen)
Nieuw ADR met `supersedes: ADR-xxxx` → oud ADR krijgt `status: superseded` en verhuist naar `archive/` → indexregel van het oude item verwijderen. Nooit een geaccepteerd ADR inhoudelijk herschrijven.

## Audit (`/sdlc:memory-audit`)
- Root-CLAUDE.md ≤ 60 regels; index bevat alleen bestaande, niet-gearchiveerde items.
- Geen twee geldige ADR's met tegenstrijdig besluit in dezelfde area.
- Verwijzingen naar code/paden bestaan nog (anders: item bijwerken of archiveren).
- Rapporteer bevindingen; wijzigingen alleen na akkoord van de gebruiker.
