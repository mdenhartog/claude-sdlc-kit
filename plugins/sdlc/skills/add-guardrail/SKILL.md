---
name: add-guardrail
description: Create (or rebuild after a major upgrade) a coding guardrail for a new language, framework, tool, identity provider or external system.
argument-hint: "<name, e.g. go | kotlin | keycloak | stripe | postgresql>"
disable-model-invocation: true
---
Create a guardrail for "$ARGUMENTS" with the skill `guardrail-author`: intake → research (current official docs and OWASP) → generate in the fixed structure → overlap check → round table → evals (3 scenarios) → register in the catalog, `deps-map.json` and this project's CLAUDE.md.

If `guardrail-$ARGUMENTS` already exists: treat it as a revision (rebuild), ask for the new version and summarise the differences.

The guardrail goes into the kit repository (`claude-sdlc-kit`, `plugins/sdlc/skills/`), written in English; open a branch and a PR there. If you are not working in the kit repository, ask for the path to the local clone.
