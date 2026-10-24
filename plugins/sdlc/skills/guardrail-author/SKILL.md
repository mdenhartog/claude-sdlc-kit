---
name: guardrail-author
description: >
  Meta-skill that creates (or rebuilds) a coding guardrail for a new language, framework, tool,
  identity provider or external system in the kit's fixed guardrail format: research of official
  docs and OWASP guidance, MUST/NEVER/security/test rules, enforceable automatic checks, overlap
  check, round-table challenge, evals, and registration in the catalog, the dependency map and the
  project's CLAUDE.md. Use when the user runs /sdlc:add-guardrail, when a new dependency or language
  has no guardrail, when the decision-gate selects a provider without a guardrail, or on a major
  version upgrade.
---

# Guardrail author

## 1. Intake
Ask (or derive): name, version, role in the system, languages/layers, **core or optional**, which projects use it. An existing guardrail with the same scope? ⇒ this is a **rebuild** (see step 8).

## 2. Research (web, current)
- Official documentation and release notes for that version (breaking changes, deprecated APIs).
- Security: OWASP Cheat Sheets, ASVS/MASVS items, the project's security page, known CVE classes.
- Common linters/scanners/formatters for the topic and their rules.
- Licence of any tool (free/open source only).
Record the sources; no rules from memory without a source.

## 3. Generate — fixed structure (template: `assets/guardrail-template.md`)
```
---
name: guardrail-<name>
description: > what it covers + "Load when ... in a project whose CLAUDE.md lists guardrail-<name> as active."
---
# Guardrail: <Name>
## Scope & versions
## MUST
## NEVER          (table anti-pattern → alternative)
## Security rules
## Test rules (TDD)
## Automatic check   (lint/scanner config + pre-commit hook + CI step)
## References (optional, references/*.md)
## Source
```
At most ~150 lines in SKILL.md; long examples go into `references/`.

## 4. Overlap check
Compare with `guardrails/catalog.md` and existing guardrails. A rule that already lives elsewhere ⇒ refer to it ("see guardrail-jwt"), do not copy it.

## 5. Challenge
Round table (`adversarial-review` part A) with security-architect, architect, qa-strategist (+ platform-engineer for infra). The moderator processes the findings; **the user approves**.

## 6. Evals
With `skill-creator`: at least 3 scenarios in `evals/` — (a) correct code is not rejected, (b) wrong code is recognised with the right rule, (c) a security flaw is recognised. The guardrail is only done when all three pass.

## 7. Register
- `plugins/sdlc/guardrails/catalog.md` — a new row.
- `plugins/sdlc/guardrails/deps-map.json` — the package names this guardrail covers (so the dependency-watch hook recognises them).
- Add the automatic checks to `templates/project` (pre-commit + CI) when it is a core guardrail.
- In the project: add the name to "Active guardrails" in CLAUDE.md and `.sdlc/project.json`; an ADR when it was a choice.
- Bump the plugin version in `plugins/sdlc/.claude-plugin/plugin.json`, regenerate the manual (`node scripts/build-manual.mjs`) and open a PR on the kit repository.

## 8. Revise on a major upgrade (rebuild)
Regenerate the guardrail from step 2 for the new version; replace old rules instead of adding to them; summarise the differences in the PR.
