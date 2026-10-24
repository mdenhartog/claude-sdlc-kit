---
description: Run a red-vs-blue round on the current branch or a unit — red-team, security-reviewer and code-reviewer attack in parallel, findings become failing tests, the developer fixes via TDD (max 3 rounds).
argument-hint: "[unit-id of branch; standaard de huidige branch]"
---

Voer deel B van de skill `adversarial-review` uit op: $ARGUMENTS (leeg = de huidige branch)

1. Zorg dat de lokale stack draait (`docker compose --profile prod-like up -d`) als dynamische tests nodig zijn.
2. Start `red-team`, `security-reviewer` (skill) en `code-reviewer` parallel; alleen lokaal/staging als doel.
3. Verzamel bevindingen; elke geldige bevinding → falende test → fix door de passende dev-agent (backend-dev/frontend-dev/mobile-dev/platform-engineer).
4. Herhaal tot er geen Critical/High open staan, maximaal 3 rondes; daarna `moderator`-besluit.
5. Schrijf het rapport in de PR-beschrijving (sectie "Challenge").
