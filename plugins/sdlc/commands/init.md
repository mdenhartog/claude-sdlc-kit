---
description: Initialise (or re-check) a project for the SDLC kit — stack questions, active guardrails, CLAUDE.md, app-memory, tooling and a first graphify run.
argument-hint: "[projectnaam]"
---

Initialiseer dit project voor de SDLC-kit. Projectnaam (optioneel): $ARGUMENTS

1. **Bestaande staat** — kijk of er al een `CLAUDE.md`, `docs/memory/`, `.claude/settings.json`, `compose.yaml` en `pyproject.toml`/`package.json` zijn. Bestaand project: niets overschrijven zonder te tonen wat er verandert en akkoord te vragen.
2. **Stack-vragen** via `decision-gate` (één AskUserQuestion-call, max. 4 vragen), alleen voor wat nog geen ADR heeft:
   - mobiel target (skill `mobile-target`): Expo / Capacitor / alleen responsive web
   - login nodig nu of later (zo ja: `identity-architecture` in fase 2 van de eerste feature)
   - optionele backend-onderdelen: geen / achtergrondtaken / cache / LLM-functies
   - productie op Kubernetes ja/nee (cluster-keuze mag later)
3. **Actieve guardrails** bepalen uit `plugins/sdlc/guardrails/catalog.md`: alle kern-guardrails voor de stack + optionele volgens de antwoorden. Controleer de actuele stabiele versies van de hoofdpakketten (web-search) en noteer ze.
4. **Bestanden** (vanuit `templates/project` van de kit als ze ontbreken): root-`CLAUDE.md` (≤ 60 regels, met de lijst actieve guardrails), map-`CLAUDE.md`'s, `.claude/rules/`, `docs/memory/index.md` + eerste ADR's van stap 2, `docs/specs/`, `docs/plans/`, `docs/security/`.
5. **Tooling** controleren: git, uv, pnpm, docker, pre-commit (en kind bij Kubernetes). Ontbreekt iets: geef het installatiecommando, installeer niet zelf zonder akkoord. Daarna `pre-commit install`.
6. **graphify** draaien op de repo (eerste knowledge graph).
7. Rapporteer: gekozen stack, actieve guardrails, aangemaakte bestanden, ontbrekende tools, en de volgende stap (`/sdlc:feature <naam>`).
