# {{PROJECT_NAME}}

Gebouwd met de claude-sdlc-kit. Werk altijd via de skill `sdlc-flow` — start een feature met `/sdlc:feature <naam>`.

## Stack
- Backend: Python + FastAPI (uv) — `backend/`
- Web: Vite + React + TypeScript + Tailwind — `apps/web/`
- Mobiel: {{MOBILE_TARGET}}
- Gedeeld: `packages/tokens` (design tokens)
- Lokaal: `docker compose --profile dev up` · productie: Kubernetes via Helm + Argo CD (`deploy/`)

## Actieve guardrails
{{ACTIVE_GUARDRAILS}}

Laad een guardrail pas als je code van dat type aanraakt. Nieuwe taal/framework/systeem: `/sdlc:add-guardrail <naam>`.

## Geheugen
- Besluiten en kennis staan in `docs/memory/` (skill `app-memory`): lees eerst `docs/memory/index.md`, daarna alleen de 1–3 relevante items.
- Dit bestand blijft ≤ 60 regels; details horen in `docs/memory/` of in de `CLAUDE.md` van een map.

## Harde regels
1. TDD: eerst een falende test (de TDD-guard-hook dwingt dit af).
2. Contract of gedrag verandert ⇒ `rebuild-not-patch`, geen flags of bijgeplakte parameters.
3. Een keuze zonder ADR ⇒ `decision-gate`; nooit stil kiezen.
4. Secure by design; geen secrets in code, logs of URL's.
5. Nooit committen op `main`; één worktree per unit (`git-workflow`).

## Commando's
- Backend-tests: `cd backend && uv run pytest`
- Web-tests: `pnpm --filter web test`
- E2E: `docker compose --profile prod-like up -d --build` en daarna `pnpm --filter web e2e`
- Alles controleren: `/sdlc:verify`
