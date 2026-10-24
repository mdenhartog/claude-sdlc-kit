# claude-sdlc-kit

Een herbruikbare SDLC voor het bouwen van applicaties met Claude Code: **spec → kleine units → test-driven**, **secure by design** in elke iteratie, agents die het werk **vanuit meerdere kanten challengen** en daarna samenkomen, harde **cleanup/rebuild-discipline**, en een **zuinig app-geheugen** voor besluiten.

Stack: Python + FastAPI (backend) · Vite + React + TypeScript + Tailwind (web, responsive) · Expo/React Native of Capacitor (mobiel) · Docker (lokaal) · Kubernetes + Helm + Argo CD (productie).

## Installeren

```bash
# 1. Nieuw project uit de template (PowerShell)
.\scripts\new-project.ps1 -Name "Mijn App" -Mobile expo        # expo | capacitor | none
# 2. Open de projectmap in Claude Code; de plugins uit .claude/settings.json worden voorgesteld
# 3. In Claude Code:
/sdlc:init
/sdlc:feature <naam>
```

In een bestaand project kun je de plugin ook los toevoegen: `/plugin marketplace add mdenhartog/claude-sdlc-kit` en daarna `/plugin install sdlc@claude-sdlc-kit`.

## De flow

```mermaid
flowchart LR
  S[1 Spec<br/>brainstorming + PO] --> T[2 Threat-model + UX<br/>STRIDE, rondetafel]
  T --> D[3 Ontwerp<br/>architect, design-system, ADR]
  D --> P[4 Units<br/>spec-decomposition]
  P --> B[5 TDD per unit<br/>worktree per unit]
  B --> C[6 Challenge<br/>red-vs-blue]
  C --> V[7 Verify<br/>tests, scans, cleanup, e2e]
  V --> F[8 PR + preview<br/>merge queue]
  F --> R[9 Release<br/>staging → akkoord → prod]
  C -. bevinding = falende test .-> B
  T & D -. open keuze .-> G{decision-gate<br/>jij kiest}
  G -. ADR .-> M[(app-memory)]
```

Elke fase heeft een **gate**; zie de skill `sdlc-flow`. Keuzes die nog niet gemaakt zijn (IdP, cluster, mobiel target, betalingen, …) worden nooit stil genomen: de `decision-gate` legt ze jou voor en schrijft het antwoord als ADR in `docs/memory/`.

## Wat zit erin

| Onderdeel | Inhoud |
|---|---|
| **Proces-skills** | `sdlc-flow`, `spec-decomposition`, `threat-model`, `secure-by-design`, `rebuild-not-patch`, `cleanup-gate`, `adversarial-review`, `decision-gate`, `identity-architecture`, `mobile-target`, `app-memory`, `design-tokens-bridge`, `git-workflow`, `guardrail-author` |
| **Guardrails** (één per taal/framework/tool) | zie [`plugins/sdlc/guardrails/catalog.md`](plugins/sdlc/guardrails/catalog.md) — backend, web, mobiel, identity (OAuth2/OIDC, JWT, TLS), infra (Docker, compose, Kubernetes, Helm), optioneel (Celery, Redis, Langfuse, Pydantic-AI, FastMCP, APScheduler, LLM) |
| **Agents** | rondetafel: `product-owner`, `architect`, `security-architect`, `ux-critic`, `qa-strategist` → `moderator` · bouwen: `backend-dev`, `frontend-dev`, `mobile-dev`, `platform-engineer`, `ui-designer` · red-vs-blue: `red-team`, `code-reviewer` (+ skill `security-reviewer`) |
| **Commands** | `/sdlc:init`, `/sdlc:feature`, `/sdlc:roundtable`, `/sdlc:redteam`, `/sdlc:verify`, `/sdlc:release`, `/sdlc:add-guardrail`, `/sdlc:memory-audit`, `/sdlc:k8s-local` |
| **Hooks** | TDD-guard (geen productiecode zonder gewijzigde test), git-guard (geen commits/push op main, geen secrets), dependency-watch (nieuwe dependency zonder guardrail → voorstel `/sdlc:add-guardrail`), stop-check (snelle checks voor einde beurt). Alleen actief in projecten met `.sdlc/project.json`. |
| **Ondersteunend** | `archify` (diagrammen), `graphify` (knowledge graph), `karpathy-guidelines`, `security-reviewer`, `blackbox-pentest`, `helm-chart-builder`, `monitoring-alerting-expert`, `web-design-guidelines` + `react-native-skills` (Vercel) |
| **Externe plugins** (per project ingeschakeld) | Superpowers (ruggengraat: brainstorming, plans, TDD, subagents, worktrees, review, verificatie), UI/UX Pro Max (design-system), frontend-design (Anthropic), Expo-skills, Playwright MCP |
| **Project-template** | root-`CLAUDE.md` ≤ 60 regels + map-`CLAUDE.md`'s + `.claude/rules` met `paths:` · `docs/memory` · FastAPI-starter met route-inventaris-tests · Vite/React-starter met Vitest + axe + Playwright (3 viewports) · design tokens met contrasttest · compose (dev/test/prod-like) · Dockerfiles (non-root, read-only) · Helm-chart met restricted defaults + NetworkPolicies · kind-config · pre-commit · CI · release-please + cosign + SBOM · Renovate |

## Uitbreiden

- **Nieuwe taal, framework, IdP of extern systeem**: `/sdlc:add-guardrail <naam>` — de skill `guardrail-author` onderzoekt de actuele docs en OWASP-richtlijnen, schrijft de guardrail in de vaste opbouw met automatische checks, laat hem challengen door de rondetafel, maakt evals en registreert hem in de catalogus en `deps-map.json`.
- **Nieuw beslispunt**: voeg een regel toe aan de catalogus in `skills/decision-gate/SKILL.md`.
- **Major upgrade** van een framework: dezelfde command herbouwt de guardrail (rebuild, niet aanvullen).

## Ontwikkelen aan de kit zelf

```bash
node --test "plugins/sdlc/hooks/tests/*.test.mjs"
```

Herkomst van overgenomen skills: [`MAPPING.md`](MAPPING.md). Licenties: [`THIRD_PARTY.md`](THIRD_PARTY.md) — alleen gratis open-source onderdelen met een controleerbare licentie.
