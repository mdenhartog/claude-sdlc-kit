---
name: project-setup
description: >
  Setup wizard and single entry point for a project using the kit: asks whether the project is new
  or existing, walks through the setup choices (where specs, stories, URS and PRDs live — repo docs,
  Claude Docs, Jira Software or Jira Product Discovery, Confluence; databases incl. vector and
  time-series; knowledge MCP servers; identity, mobile, GxP, deployment, design process,
  integrations), records every answer as an ADR plus a routing file so later SDLC actions go to the
  right place, activates the matching guardrails, and for an existing project first scans the code
  and imports existing requirements. Use when a project starts, when the user runs /sdlc:setup or
  /sdlc:init, when they want to reconfigure where work goes, or when they adopt the kit in an
  existing codebase.
---

# Project setup wizard

Ask in rounds of at most four questions (AskUserQuestion), recommendation first. Never assume an answer; an answer already recorded as an ADR is shown and only changed on request (supersede). All output is English.

## Round 0 — Which situation?
| Option | What happens next |
|---|---|
| **New project, empty folder** | run the kit's `scripts/new-project.ps1` with the options from rounds 1–3 (ask before running), then continue here |
| **New project, already scaffolded** | continue with round 1 |
| **Existing codebase, adopt the kit** | run *Existing-project onboarding* (below) first, then rounds 1–3 with the detected values pre-filled |
| **Reconfigure** | show the current `.sdlc/project.json` + ADRs and ask only what the user wants to change |

## Round 1 — Where does the work live? (decision area `work-tracking`)
| Option | Specs / stories | Recommended when |
|---|---|---|
| **Repo docs** (default) | `docs/specs/`, `docs/plans/` in Git | small team, everything reviewed in PRs |
| **Claude Docs** | a shared doc per spec (Claude Docs connector), mirrored to `docs/specs/` | stakeholders comment outside Git |
| **Jira Software** | Epic per feature, Story per unit, acceptance criteria in the story, links to PRs | delivery team already plans in Jira |
| **Jira Product Discovery** | Idea per opportunity during brainstorming; promoted to a Jira Software epic when approved | product discovery before commitment |
| **Confluence** (extra) | PRD/URS pages; the repo keeps the traceable copy | organisation documents in Confluence |
Ask also: the Jira project key(s) / Confluence space / Claude Docs folder, and who approves specs.

## Round 2 — Data and knowledge (decision area `database`, `knowledge`)
| Need | Options (recommended first) | Guardrail |
|---|---|---|
| Relational (always) | **PostgreSQL** · other via `/sdlc:add-guardrail` | guardrail-sqlalchemy-alembic |
| Vector search / RAG | none · **pgvector** (same Postgres) · Qdrant · Weaviate · Milvus | guardrail-pgvector / generated |
| Time series | none · **TimescaleDB** (same Postgres) · InfluxDB · QuestDB · ClickHouse | guardrail-timescaledb / generated |
| Cache / queue | none · Redis · Celery+Redis | guardrail-redis / -celery |
| Full-text search | Postgres FTS · OpenSearch · Meilisearch | generated |
| Knowledge for Claude | none · MCP server(s) (company wiki, Confluence, Drive, an internal docs MCP) · graphify knowledge graph | registered in `.mcp.json` or as a connector; read-only by default |
Prefer extensions of the one Postgres (pgvector, TimescaleDB) until scale or isolation needs justify a separate store — fewer moving parts to secure and back up.

## Round 3 — Platform choices (existing decision areas)
Mobile target (`mobile-target`), identity (`identity-architecture`), GxP relevance (`gamp5-validation`), design process (`clickable-prototype`), integrations with other applications (`api-integration`), hosting/GitOps (`guardrail-kubernetes`). Ask only what is relevant now; the rest may be `deferred` (the decision gate asks again when a spec needs it).

## Recording the answers
1. One ADR per decision (`app-memory` format) + index lines.
2. `.sdlc/project.json`: `activeGuardrails`, and a `setup` block, e.g.:
```json
"setup": {
  "projectKind": "existing",
  "workTracking": { "specs": "jira-software", "jiraProject": "ABC", "discovery": "jira-product-discovery", "discoveryProject": "ABCD", "docs": "confluence", "confluenceSpace": "ENG" },
  "databases": { "relational": "postgresql", "vector": "pgvector", "timeseries": "none" },
  "knowledgeMcp": ["confluence"],
  "gxp": false, "mobile": "expo", "designProcess": "claude-design"
}
```
3. `docs/memory/components/work-routing.md`: the routing table below, filled in for this project.
4. Guardrails activated in CLAUDE.md; missing ones created with `/sdlc:add-guardrail`.
5. Compose/config changes (e.g. the pgvector or TimescaleDB Postgres image, an MCP server in `.mcp.json`) are proposed as a diff and applied after approval, test-first where code is involved.

## Routing — where each SDLC action goes
| Action | repo docs | Claude Docs | Jira Software | Jira Product Discovery |
|---|---|---|---|---|
| Brainstorm outcome | `docs/specs/<f>.md` draft | doc draft | — | Idea with problem, impact, evidence |
| Approved spec | `docs/specs/<f>.md` | doc + repo copy | Epic + description, repo copy | Idea → "promote" to Software epic |
| Units (phase 4) | `docs/plans/<f>.md` | repo | Story per unit, criteria as checklist, repo plan | — |
| Progress | PR / commits | — | transitions + PR links | delivery status from epic |
| ADRs, threat model, validation | always in the repo (`docs/`, `validation/`) | linked | linked | linked |
The repo always keeps the authoritative, traceable copy (ADRs, URS, scenarios); external tools carry the collaboration view. Use the Atlassian / Claude Docs connectors when this session has them; if a write tool is missing, prepare the content and ask the user to create it (never fake a link).

## Existing-project onboarding
1. **Scan**: graphify on the repo; detect languages, frameworks, databases, CI, containers, IdP; map them to guardrails (`deps-map.json`, catalog). Report coverage gaps.
2. **Reverse-document**: archify architecture diagram, `docs/memory/components/*.md` per component (contract, dependencies), ADRs with status `accepted (existing)` for decisions already embodied in the code.
3. **Import requirements**: from the chosen source — Jira (epics/stories via JQL), Confluence or Claude Docs pages (PRD, URS), or a URL the user gives — into `docs/specs/` and, for GxP, `validation/requirements/urs.yaml`, each item linked to its source.
4. **Baseline quality**: run the kit's checks in report mode (tests, coverage, scans, audit); record the gaps as backlog, not as failures to fix silently.
5. **Adopt gradually**: hooks and guardrails apply to new and changed code; legacy code is brought up to standard when it is touched (rebuild-not-patch).

## Rules
- Each question shows options, the recommendation and consequences (security, cost, lock-in).
- Never write to Jira, Confluence or Claude Docs without the user's approval of the target project/space.
- Secrets (tokens for Jira, MCP servers) never go into files; use the connectors or the secret store.
