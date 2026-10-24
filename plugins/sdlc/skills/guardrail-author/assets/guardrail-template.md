---
name: guardrail-<naam>
description: >
  Coding guardrail for <onderwerp>: <de belangrijkste aspecten in één zin>. Load when writing,
  reviewing or testing <onderwerp> code in a project whose CLAUDE.md lists guardrail-<naam> as active.
---

# Guardrail: <Naam>

## Scope & versies
- Versie(s): <x.y> — altijd laatste stabiele, controleren bij init.
- Geldt voor: <lagen/mappen>. Combineer met: <andere guardrails>.

## MUST
- <regel> — <waarom, kort>

## NEVER
| Anti-pattern | Alternatief |
|---|---|
| <fout patroon> | <goed patroon> |

## Security-regels
- <regel met verwijzing naar OWASP/ASVS/MASVS-id>

## Test-regels (TDD)
- <wat minimaal getest wordt, met welk framework>

## Automatische check
- Linter/scanner + config: <...>
- Pre-commit-hook: <...>
- CI-stap: <...>

## Referenties
- `references/<onderwerp>.md` — <inhoud>

## Bron
- <officiële docs + versie>, <OWASP cheat sheet>, <overige bronnen>
