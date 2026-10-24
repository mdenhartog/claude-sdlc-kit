# claude-sdlc-kit

A reusable SDLC for building applications with Claude Code: **spec → small units → test-driven**, **secure by design** in every iteration, agents that **challenge the work from several sides** and then converge, a hard **cleanup/rebuild discipline**, a **token-efficient app memory** for decisions, contract-first **integrations between applications**, an optional **clickable prototype** phase in Claude Design, and an optional **GAMP 5 validation** track with automatically collected evidence.

Stack: Python + FastAPI (backend) · Vite + React + TypeScript + Tailwind (responsive web) · Expo/React Native or Capacitor (mobile) · Docker (local) · Kubernetes + Helm + Argo CD (production).

## Start here

**[`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md)** — build your first app (a to-do list) with the kit, step by step: every command written out, and after each step what you should see. The same guide is the first section of the manual.

## Manual

**[`docs/manual/index.html`](docs/manual/index.html)** — an interactive manual generated from the kit itself (every skill, agent, command, guardrail, phase and decision area), with a quick-start checklist, a phase explorer (incl. the GAMP 5 track), a "which command do I need" finder, step-by-step guides, search (`/` or Ctrl+K), dark mode, and diagrams made with the kit's archify skill. Open it in a browser; regenerate it with `node scripts/build-manual.mjs`.

## Install

Works on **Windows, Linux and macOS**: every kit script is Node (`node scripts/<name>.mjs`), hooks are Node, and generated projects run CI on Ubuntu. Needs Git, Node 24+, Docker, uv, pnpm and pre-commit.

```bash
# 1. Once: gstack (pinned, optional but recommended for design and plan challenge; needs Bun)
node scripts/install-gstack.mjs
# 2. New project from the template
node scripts/new-project.mjs --name "My App" --mobile expo --gxp   # --mobile expo|capacitor|none, --gxp optional, --git-host github|bitbucket
# 3. Open the project folder in Claude Code; the plugins from .claude/settings.json are offered
# 4. In Claude Code:
/claude-hud:setup
/sdlc:setup            # wizard: new or existing project, work tracking, databases, knowledge, routing
/sdlc:feature <name>
```

In an existing project you can add the plugin on its own: `/plugin marketplace add mdenhartog/claude-sdlc-kit`, then `/plugin install sdlc@claude-sdlc-kit`.

## The flow

```mermaid
flowchart LR
  S[1 Spec<br/>brainstorming + PO] --> T[2 Threat model + UX<br/>STRIDE, round table]
  T --> D[3 Design<br/>architect, design system, ADR]
  D --> PR[3a Prototype<br/>optional, Claude Design]
  PR --> P[4 Units<br/>spec-decomposition]
  D --> P
  P --> B[5 TDD per unit<br/>worktree per unit]
  B --> C[6 Challenge<br/>red vs blue]
  C --> V[7 Verify<br/>tests, scans, cleanup, e2e]
  V --> F[8 PR + preview<br/>merge queue]
  F --> R[9 Release<br/>staging → approval → prod]
  C -. finding = failing test .-> B
  T & D -. open choice .-> G{decision gate<br/>you choose}
  G -. ADR .-> M[(app memory)]
```

Every phase has a **gate**; see the skill `sdlc-flow`. Choices that have not been made (IdP, cluster, mobile target, API style, payments, …) are never made silently: the `decision-gate` puts them to you and records the answer as an ADR in `docs/memory/`.

## What is inside

| Part | Content |
|---|---|
| **Process skills** | `project-setup` (setup wizard), `control-room` (unattended runs, approvals from the phone), `production-signals` (phase 10: production → new intent), `sdlc-flow`, `spec-decomposition`, `threat-model`, `secure-by-design`, `rebuild-not-patch`, `cleanup-gate`, `adversarial-review`, `decision-gate`, `identity-architecture`, `mobile-target`, `api-integration`, `clickable-prototype`, `app-memory`, `design-tokens-bridge`, `git-workflow`, `guardrail-author` |
| **Guardrails** (one per language/framework/tool) | see [`plugins/sdlc/guardrails/catalog.md`](plugins/sdlc/guardrails/catalog.md) |
| **Agents** | round table: `product-owner`, `architect`, `security-architect`, `ux-critic`, `qa-strategist` → `moderator` · build: `backend-dev`, `frontend-dev`, `mobile-dev`, `platform-engineer`, `ui-designer` · red vs blue: `red-team`, `code-reviewer` (+ skill `security-reviewer`) |
| **Commands** | `/sdlc:setup` (start here), `/sdlc:control-room`, `/sdlc:signals`, `/sdlc:init`, `/sdlc:feature`, `/sdlc:prototype`, `/sdlc:integrate`, `/sdlc:roundtable`, `/sdlc:redteam`, `/sdlc:verify`, `/sdlc:gxp`, `/sdlc:validation-package`, `/sdlc:release`, `/sdlc:add-guardrail`, `/sdlc:memory-audit`, `/sdlc:k8s-local` |
| **External tools** | Superpowers (v7.0.1), gstack selected skills (pinned commit), UI/UX Pro Max (v2.15.0), frontend-design, Expo skills, Claude HUD (v0.13.0) for session monitoring, Playwright MCP — see the manual's *External tools* |
| **Model routing** | cheapest model per task with automatic escalation (`model-routing`, `scout` agent on Haiku); optional local Ollama session for light tasks (`scripts/claude-local.mjs`) |
| **GAMP 5** | optional validation track: URS, risk assessment, scenario YAML, Playwright evidence per step, audit-ready package with SHA-256 manifest (`-Gxp`) |
| **Hooks** | TDD guard, git guard, dependency watch, stop check — active only in projects with `.sdlc/project.json` |
| **Project template** | see `templates/project`; verified end to end by `scripts/smoketest.mjs` |

## Extending
- **New language, framework, IdP or external system**: `/sdlc:add-guardrail <name>`.
- **New decision point**: add a row to the catalog in `skills/decision-gate/SKILL.md`.
- **Major upgrade** of a framework: the same command rebuilds the guardrail.

## Working on the kit
See [`CLAUDE.md`](CLAUDE.md). Tests: `node --test "plugins/sdlc/hooks/tests/*.test.mjs"` `node --test "scripts/tests/*.test.mjs"`, `node scripts/smoketest.mjs` and, in a Linux container, `node scripts/linux-smoketest.mjs`.

Provenance of carried-over skills: [`MAPPING.md`](MAPPING.md). Licences: [`THIRD_PARTY.md`](THIRD_PARTY.md). Headless runs and the Control Room: [`docs/proposals/headless-control-room.md`](docs/proposals/headless-control-room.md).
