---
name: guardrail-<name>
description: >
  Coding guardrail for <topic>: <the most important aspects in one sentence>. Load when writing,
  reviewing or testing <topic> code in a project whose CLAUDE.md lists guardrail-<name> as active.
---

# Guardrail: <Name>

## Scope & versions
- Version(s): <x.y> — always the latest stable, checked at init.
- Applies to: <layers/folders>. Combine with: <other guardrails>.

## MUST
- <rule> — <why, briefly>

## NEVER
| Anti-pattern | Alternative |
|---|---|
| <wrong pattern> | <right pattern> |

## Security rules
- <rule with a reference to an OWASP/ASVS/MASVS id>

## Test rules (TDD)
- <what is tested at minimum, with which framework>

## Automatic check
- Linter/scanner + config: <...>
- Pre-commit hook: <...>
- CI step: <...>

## References
- `references/<topic>.md` — <content>

## Source
- <official docs + version>, <OWASP cheat sheet>, <other sources>
