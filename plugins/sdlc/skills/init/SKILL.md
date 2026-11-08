---
name: init
description: Initialise (or re-check) a project for the SDLC kit — stack questions, active guardrails, CLAUDE.md, app-memory, tooling and a first graphify run.
argument-hint: "[project name]"
disable-model-invocation: true
---
Initialise this project for the SDLC kit. Project name (optional): $ARGUMENTS

> For a first setup or a reconfiguration use `/sdlc:setup` (skill `project-setup`): it asks whether the project is new or existing, where the work lives (repo docs, Claude Docs, Jira, Jira Product Discovery, Confluence), databases and knowledge MCP servers. `/sdlc:init` runs the technical checks below and calls the setup wizard when `.sdlc/project.json` has no `setup` block yet.

1. **Current state** — check whether `CLAUDE.md`, `docs/memory/`, `.claude/settings.json`, `.sdlc/project.json`, `compose.yaml` and `pyproject.toml`/`package.json` exist. Existing project: overwrite nothing without showing what changes and asking for approval.
2. **Stack questions** via the `decision-gate` (one AskUserQuestion call, max. 4 questions), only for what has no ADR yet:
   - mobile target (skill `mobile-target`): Expo / Capacitor / responsive web only
   - login needed now or later (if so: `identity-architecture` in phase 2 of the first feature)
   - optional backend parts: none / background jobs / cache / LLM features / integrations with other applications
   - GxP-regulated functions that need GAMP 5 validation (skill `gamp5-validation`)
   - production on Kubernetes yes/no (the cluster choice can come later)
3. **Active guardrails** from `plugins/sdlc/guardrails/catalog.md`: all core guardrails for the stack + optional ones per the answers. Check the current stable versions of the main packages (web search) and note them.
4. **Files** (from the kit's `templates/project` when missing): root `CLAUDE.md` (≤ 60 lines, with the list of active guardrails), folder `CLAUDE.md` files, `.claude/rules/`, `docs/memory/index.md` + the first ADRs from step 2, `docs/specs/`, `docs/plans/`, `docs/security/`, `docs/design/`, and `validation/` when GxP applies. All content in English.
5. **Tooling** check: git, uv, pnpm, docker, pre-commit (and kind for Kubernetes). Missing: give the install command, do not install without approval. Then `pre-commit install --hook-type pre-commit --hook-type commit-msg`.
   - **gstack**: check `~/.claude/skills/gstack` is at the pinned commit from the kit's `scripts/install-gstack.mjs`; if missing or different, offer to run that script (needs Bun); never add gstack's "/browse for all browsing" rule.
   - **Claude HUD**: if the status line is not configured yet, ask the user to run `/claude-hud:setup` once (it writes the status line to their Claude settings).
6. Run **graphify** on the repo (first knowledge graph).
7. Report: chosen stack, active guardrails, created files, missing tools, and the next step (`/sdlc:feature <name>`).
