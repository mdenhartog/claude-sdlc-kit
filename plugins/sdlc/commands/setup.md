---
description: Start here — setup wizard for a new or existing project. Choices for work tracking (repo docs, Claude Docs, Jira Software, Jira Product Discovery, Confluence), databases (PostgreSQL, pgvector, TimescaleDB, …), knowledge MCP servers and platform options; routes all later SDLC actions.
argument-hint: "[new | existing | reconfigure]"
---

Run the skill `project-setup` ($ARGUMENTS; empty = ask round 0).

1. Determine the situation (new / scaffolded / existing / reconfigure).
2. Existing codebase: run the onboarding (scan, reverse-document, import requirements, baseline) before asking the choices.
3. Ask rounds 1–3 with recommendations; record ADRs, the `setup` block in `.sdlc/project.json` and the routing in `docs/memory/components/work-routing.md`.
4. Propose config changes (compose images, `.mcp.json`, guardrails) as a diff; apply after approval.
5. Finish with the tooling and plugin checks from `/sdlc:init` and report what was configured and the next step (`/sdlc:feature <name>`).
