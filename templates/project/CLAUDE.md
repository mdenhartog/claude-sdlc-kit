# {{PROJECT_NAME}}

Built with the claude-sdlc-kit. Always work through the skill `sdlc-flow` — start a feature with `/sdlc:feature <name>`.

## Language

All project artefacts are written in English: code, comments, docs, specs, ADRs, test scenarios, validation evidence, commit messages and PRs.

## Stack

- Backend: Python + FastAPI (uv) — `backend/`
- Web: Vite + React + TypeScript + Tailwind — `apps/web/`
- Mobile: {{MOBILE_TARGET}}
- Shared: `packages/tokens` (design tokens)
- Local: `docker compose --profile dev up` · production: Kubernetes via Helm + Argo CD (`deploy/`)

## Active guardrails

{{ACTIVE_GUARDRAILS}}

Load a guardrail only when you touch code of that type. New language/framework/system: `/sdlc:add-guardrail <name>`.

## Memory

- Decisions and knowledge live in `docs/memory/` (skill `app-memory`): read `docs/memory/index.md` first, then only the 1–3 relevant items.
- This file stays ≤ 60 lines; details belong in `docs/memory/` or in a folder's own `CLAUDE.md`.

## Hard rules

1. TDD: a failing test first (the TDD-guard hook enforces this).
2. Contract or behaviour changes ⇒ `rebuild-not-patch`, no flags or bolted-on parameters.
3. A choice without an ADR ⇒ `decision-gate`; never choose silently. Place every new responsibility with the architecture (skill `architecture`, `docs/architecture/`): code goes in the component that owns it, imports follow `model.json`, and a change to the architecture is designed in phase 3, never made while building.
4. Secure by design; no secrets in code, logs or URLs.
5. Never commit on `main`. One feature branch and one pull request per feature (`node scripts/feature.mjs start <feature>`); each unit in its own local worktree (`feature.mjs unit U-<feature>-<nn>`, branch `unit/INT-nnn/<feature>/<nn>`) that lands in the feature branch (`feature.mjs land`): no pull request, push or CI per unit; a red CI run becomes repair rounds per unit (`node scripts/ci-triage.mjs`) pushed together (`git-workflow`). Every commit has `Refs: INT-nnn` and `Unit: U-<feature>-<nn>` trailers, so `docs/STATUS.md` shows what is being built.
6. Docs ship with the feature (skill `documentation`): user-guide page, API reference (`node scripts/docs.mjs api`) and architecture/technical updates are phase 8 outputs; `node scripts/docs.mjs check` must pass. Videos only at the end (`/sdlc:tutorial`).
7. Markdown must pass markdownlint (`.markdownlint-cli2.jsonc`): blank line around headings, lists, tables and code fences, a language on every fence, one H1. Run `npx markdownlint-cli2 --fix` after writing any `.md` file; never leave it to the commit hook.

## Commands

- Backend tests: `cd backend && uv run pytest`
- Web tests: `pnpm --filter web test`
- E2E: `docker compose --profile prod-like up -d --build --wait`, then `pnpm --filter web e2e`
- What is being built now (intent → feature → unit): `/sdlc:status`, `node scripts/status.mjs`, page `docs/STATUS.md`
- Dependency audit: `pnpm run audit`
- Architecture: `/sdlc:architecture`, `node scripts/architecture.mjs check` (render the table: `render`)
- Docs: `/sdlc:documentation`, `node scripts/docs.mjs check`; tutorial video: `/sdlc:tutorial`
- Markdown lint: `npx markdownlint-cli2` (add `--fix` to repair)
- Check everything: `/sdlc:verify`
