---
description: Create (or rebuild after a major upgrade) a coding guardrail for a new language, framework, tool, identity provider or external system.
argument-hint: "<naam, bv. go | kotlin | keycloak | stripe | postgresql>"
---

Maak een guardrail voor "$ARGUMENTS" met de skill `guardrail-author`: intake → onderzoek (actuele officiële docs en OWASP) → genereren in de vaste opbouw → overlapcheck → rondetafel → evals (3 scenario's) → registreren in de catalogus en in de CLAUDE.md van dit project.

Bestaat `guardrail-$ARGUMENTS` al: behandel het als herziening (rebuild), vraag naar de nieuwe versie en vat de verschillen samen.

De guardrail komt in de kit-repo (`claude-sdlc-kit`, `plugins/sdlc/skills/`); open daar een branch en PR. Werk je niet in de kit-repo, vraag dan het pad naar de lokale clone.
