---
name: guardrail-author
description: >
  Meta-skill that creates (or rebuilds) a coding guardrail for a new language, framework, tool,
  identity provider or external system in the kit's fixed guardrail format: research of official
  docs and OWASP guidance, MUST/NEVER/security/test rules, enforceable automatic checks, overlap
  check, round-table challenge, evals, and registration in the catalog and the project's CLAUDE.md.
  Use when the user runs /sdlc:add-guardrail, when a new dependency or language has no guardrail,
  when the decision-gate selects a provider without guardrail, or on a major version upgrade.
---

# Guardrail-author

## 1. Intake
Vraag (of leid af): naam, versie, rol in het systeem, talen/lagen, **kern of optioneel**, welke projecten het gebruiken. Bestaande guardrail met dezelfde scope? ⇒ dit is een **rebuild** (zie stap 8).

## 2. Onderzoek (web, actueel)
- Officiële documentatie en release notes van die versie (breaking changes, deprecated API's).
- Security: OWASP Cheat Sheets, ASVS/MASVS-items, de security-pagina van het project, bekende CVE-klassen.
- Gangbare linters/scanners/formatters voor dit onderwerp en hun regels.
- Licentie van eventuele tools (alleen gratis/open source).
Noteer bronnen; geen regels uit het geheugen zonder bron.

## 3. Genereren — vaste opbouw (sjabloon: `assets/guardrail-template.md`)
```
---
name: guardrail-<naam>
description: > wat het afdekt + "Load when ... in a project whose CLAUDE.md lists guardrail-<naam> as active."
---
# Guardrail: <Naam>
## Scope & versies
## MUST
## NEVER          (tabel anti-pattern → alternatief)
## Security-regels
## Test-regels (TDD)
## Automatische check   (lint/scanner-config + pre-commit-hook + CI-stap)
## Referenties (optioneel, references/*.md)
## Bron
```
Max. ~150 regels in SKILL.md; lange voorbeelden in `references/`.

## 4. Overlapcheck
Vergelijk met `guardrails/catalog.md` en bestaande guardrails. Regel die al elders staat ⇒ verwijzen ("zie guardrail-jwt"), niet kopiëren.

## 5. Challenge
Rondetafel (`adversarial-review` deel A) met security-architect, architect, qa-strategist (+ platform-engineer bij infra). Moderator verwerkt; **gebruiker keurt goed**.

## 6. Evals
Met `skill-creator`: minimaal 3 scenario's in `evals/` — (a) correcte code wordt niet afgekeurd, (b) foute code wordt herkend met de juiste regel, (c) een security-fout wordt herkend. De guardrail is pas klaar als alle drie slagen.

## 7. Registreren
- `plugins/sdlc/guardrails/catalog.md` — nieuwe rij.
- `plugins/sdlc/guardrails/deps-map.json` — de package-namen die deze guardrail dekt (zodat de dependency-watch-hook ze herkent).
- Automatische checks toevoegen aan `templates/project` (pre-commit + CI) als het een kern-guardrail is.
- In het project: naam toevoegen aan "Actieve guardrails" in CLAUDE.md; ADR als het een keuze was.
- Plugin-versie bumpen in `plugins/sdlc/.claude-plugin/plugin.json` en een PR op de kit-repo openen.

## 8. Herzien bij major upgrade (rebuild)
Guardrail opnieuw genereren vanaf stap 2 voor de nieuwe versie; oude regels niet aanvullen maar vervangen; verschil samenvatten in de PR.
