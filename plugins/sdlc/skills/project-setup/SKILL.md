---
name: project-setup
description: >
  Setup wizard and single entry point for a project using the kit: asks whether the project is new
  or existing, walks through the setup choices (where specs, stories, URS and PRDs live — repo docs,
  Claude Docs, Jira Software or Jira Product Discovery, Confluence; databases incl. vector and
  time-series; knowledge MCP servers; identity, mobile, GxP, deployment, design process and design style with supplied brand assets,
  integrations), always asks the GAMP 5 question, asks which systems to integrate with and creates
  guardrails for unknown systems by web research and questions, records every answer as an ADR,
  generates the project-specific workflow and routing that the whole flow follows, and for an
  existing project first scans the code and imports existing requirements. Use when a project starts, when the user runs /sdlc:setup or
  /sdlc:init, when they want to reconfigure where work goes, or when they adopt the kit in an
  existing codebase.
---

# Project setup wizard

Ask in rounds of at most four questions (AskUserQuestion), recommendation first. Never assume an answer; an answer already recorded as an ADR is shown and only changed on request (supersede). All output is English.

## Round 0 — Which situation?
| Option | What happens next |
|---|---|
| **New project, empty folder** | run `node scripts/check-tools.mjs` from the kit first (Docker must be running, `gh` logged in); then run the kit's `scripts/new-project.mjs` with the options from the questionnaire (ask before running). Do not ask for an owner: the image names default to the logged-in GitHub account and follow the repository by themselves (`scripts/images.mjs` in pre-commit, checked in CI). Pass `--owner <organisation>` only when the user says the repository goes to an organisation; creating the repository there is enough as well. When the folder already holds the project, running the script again only repairs it; never delete the folder. Then continue here |
| **New project, already scaffolded** | continue with round 1 |
| **Existing codebase, adopt the kit** | run *Existing-project onboarding* (below) first, then the questionnaire with the detected values pre-filled |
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

## Round 1b — Source control host (decision area `source-control`)
| Host | CI | Pull requests and protection | Release | Notes |
|---|---|---|---|---|
| **GitHub** (default) | GitHub Actions (`.github/workflows/ci.yml`, `release.yml`) | PR template, branch protection, merge queue, required checks | release-please + GHCR, cosign keyless | the kit's marketplace lives on GitHub |
| **Bitbucket Cloud** | Bitbucket Pipelines (`bitbucket-pipelines.yml` from `templates/optional/bitbucket`) | branch restrictions on `main` (no direct push, PR required), merge checks (min. approvals, passing builds, no open tasks), squash merge as default strategy; PR description template via repository settings | `release` custom pipeline: `commit-and-tag-version` (conventional commits → version + CHANGELOG + tag), image push to the chosen registry, cosign with a key from secured repository variables | Renovate supports Bitbucket; secrets as *secured* repository/deployment variables |
| **Bitbucket Data Center** | Bitbucket Pipelines is not available — use Bamboo or Jenkins; the kit's pipeline steps are the reference to port | branch permissions + merge checks (required builds and approvers) | same release steps in the chosen CI | Jira links via the Jira integration |
Scaffolder: `--git-host github|bitbucket`. The chosen host also decides how the plugin marketplace is reached (`extraKnownMarketplaces` `github` source, or `git` source with the Bitbucket URL when the kit is mirrored there). Commit conventions, worktrees, hooks (`git-guard`) and the TDD flow are host-independent.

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

## Round 3 — GAMP 5 validation (always asked, decision area `gxp`)
GAMP 5 decides whether functions may be executed in production at all, so it is never skipped or deferred:
1. Does the system create, change or use GxP records or support GxP decisions? (yes / no / partly — which functions)
2. If yes or partly: GAMP software category (3 / 4 / 5), 21 CFR Part 11 and/or EU Annex 11 applicable, who the QA approver is.
3. Consequence: yes/partly ⇒ the GAMP 5 track (`gamp5-validation`) is switched on for those functions, `validation/` is added (scaffolder `--gxp` or `templates/optional/gxp`), and the production gate requires the QA-approved validation package. No ⇒ recorded as an ADR with the reason; it is asked again when a spec touches GxP triggers.

## Round 4 — Platform choices
Mobile target (`mobile-target`), login and identity (`identity-architecture`), design process — Claude Design prototype yes/no (`clickable-prototype`), hosting/GitOps (`guardrail-kubernetes`). Ask only what is relevant now; the rest may be `deferred` (the decision gate asks again when a spec needs it).

## Round 4b — Design style (decision area `design-system`)
Every UI needs a deliberate design style; ask where it comes from:
| Source | What the user supplies | What happens |
|---|---|---|
| **Existing brand / design system** | brand guide (PDF), logo (SVG), fonts and their licences, colour codes, a Figma file or exported tokens, screenshots or the URL of a site/app to match | stored in `docs/design/brand/`; `design-tokens-bridge` turns it into `packages/tokens` (contrast-tested); missing parts are asked, never invented |
| **Claude Design system** | a Design System artifact made in Claude Desktop / claude.ai (link) | read and converted to tokens; prototypes then use the same system |
| **Generate a new style** | product, audience, tone words, examples they like and dislike | gstack `/design-consultation` with ui-ux-pro-max proposes three directions (with `/design-shotgun` variants); the user picks one |
| **Decide at the first feature** | — | ADR `deferred`; phase 3 of the first feature asks again |
Always ask as well: light/dark mode, accessibility level (WCAG 2.2 AA default), languages, and styles to avoid. The anti-generic-AI rules of `guardrail-tailwind` apply unless the chosen style deliberately overrides one (ADR).

## Round 4c — Agents, MCP servers and chat channels (decision areas `agent-platform`, `rag`, `channels`)
Ask only when the project will contain agents (skill `agent-platform`). Platform: **self** (Docker Desktop, Kubernetes), **aws** (Amazon Bedrock AgentCore Runtime and Memory) or **hybrid**; channels: none, Telegram, WhatsApp, both (each needs an allow-list of chats or numbers); knowledge: none, pgvector, or a Bedrock Knowledge Base; for aws/hybrid also region, inbound auth (IAM or JWT) and whether to publish to the AWS Agent Registry. New project: scaffolder `--agents --platform <p> --channels <list>`; existing project: `/sdlc:component`. Libraries are always resolved to their latest compatible versions.

## Round 4d — Quality attributes (decision area `architecture`)
The targets that shape the start architecture. Ask what is known; unknown ⇒ a sensible default marked as an assumption in the ADR:
| Attribute | Question | Default |
|---|---|---|
| Users and load | how many users (now, in a year), peak concurrent use, expected data volume | tens of users, low load |
| Availability | office hours or 24/7; acceptable downtime; recovery time and data loss (RTO/RPO) | office hours, RTO 4 h, RPO 24 h |
| Latency | response time users expect for the main tasks | p95 < 500 ms for API calls |
| Data residency and retention | where data must stay (EU, on-prem); how long it is kept; deletion duties (GDPR) | EU, retention per data class |
| Offline and devices | must it work offline; which devices | online only; phone, tablet, desktop |
| Change rate and team | how often you release; who builds and runs it | weekly, one small team |
Recorded as ADR `architecture` (quality attributes) and used by the baseline.

## Round 5 — Systems to integrate with (decision area `api-style`)
1. Ask which systems the application must talk to (ERP, CRM, LIMS, MES, identity provider, payment, e-mail, document management, other internal applications, …) and, per system: direction (we call it / it calls us / events), the interface it offers (REST, SOAP, gRPC, events, files, database), environment (cloud / on-prem), data classification.
2. Check each system against `guardrails/catalog.md` and `deps-map.json`. **Unknown system ⇒ create its guardrail now** with `guardrail-author`:
   - research on the internet: the vendor's official API documentation, authentication methods, rate limits, versioning and deprecation policy, SDKs and their licences, known security advisories, sandbox/test environments;
   - ask the user what the research cannot answer: which version/edition is used, which modules, test environment and credentials process (never the secrets themselves), owner of the integration on the other side, SLAs, data that may (not) be exchanged;
   - result: `guardrail-<system>` in the fixed format, challenged by the round table, registered in the catalog and in `.sdlc/project.json`.
3. Each integration gets an entry in the workflow (below) so the first feature that needs it runs through `api-integration` (contract first, both sides secured).

## The complete questionnaire (top to bottom)
| # | Question | Default / recommendation | Recorded as |
|---|---|---|---|
| 0 | New, scaffolded, existing or reconfigure? | — | `setup.projectKind` |
| 1 | Where do specs, stories, PRDs and URS live; Jira/Confluence/Claude Docs targets; who approves specs? | repo docs | ADR `work-tracking`, routing table |
| 1b | Where is the code hosted? GitHub / Bitbucket Cloud / Bitbucket Data Center; repository and project key; who may merge | GitHub | ADR `source-control`, CI and release templates |
| 2 | Relational database? | PostgreSQL | ADR `database` |
| 3 | Vector search needed? Which store? | none / pgvector | ADR `database`, guardrail |
| 4 | Time series needed? Which store? | none / TimescaleDB | ADR `database`, guardrail |
| 5 | Cache, queue or full-text search? | none | ADR, guardrail |
| 6 | Knowledge MCP servers for Claude? | none (graphify always) | ADR `knowledge`, `.mcp.json` |
| 7 | GxP relevance, GAMP category, Part 11 / Annex 11, QA approver | must be answered | ADR `gxp`, `validation/system.yaml` |
| 8 | Mobile app? Expo / Capacitor / responsive web | responsive web | ADR `mobile-target` |
| 8b | If mobile: which platforms — Android and iOS, Android only, or iOS only; minimum OS versions; phone, tablet or both; distribution (public stores, private/enterprise MDM, internal testing only) | Android and iOS, phone + tablet | ADR `mobile-target`, EAS/Capacitor build profiles, Maestro devices |
| 9 | Login, users, roles, IdP | deferred until a spec needs it | ADR `identity` |
| 10 | Clickable prototype in Claude Design before building? | per feature | ADR `design-process` |
| 10b | Design style: existing brand (assets supplied), Claude Design system, generate a new style, or decide later; light/dark, WCAG level, languages, styles to avoid | generate at first feature | ADR `design-system`, `docs/design/brand/`, `packages/tokens` |
| 11 | Which systems to integrate with — per system interface, direction, environment, data | none | ADR `api-style`, `guardrail-<system>` |
| 12 | Hosting: Kubernetes (cluster, registry, GitOps) | Kubernetes, choices deferred | ADR `hosting` |
| 13b | Production signals for phase 10: which monitoring, error tracking, feedback/support and eval sources; schedule of continuous evals | Sentry/Grafana if present, synthetic journeys daily | ADR `observability`, `production-signals` sources |
| 13c | Models and token budget: automatic model routing (Haiku → Sonnet → Opus with escalation), a local model via Ollama for light tasks (which model), or a hybrid gateway | routing on, no local model | ADR `model-routing`, `.sdlc/project.json` `models` |
| 13d | Bug agent after a release: off, watch (detect, register and triage only) or fix (also fix up to a pull request); watch window after a release, attempt budget, maximum open fix pull requests | fix, 48 hours, 3 attempts, 3 open fixes (off for a first test without a release) | ADR `bug-agent`, `.sdlc/project.json` `setup.bugAgent` |
| 13 | Autonomy: where must Claude stop for your approval beyond the fixed gates? | fixed gates only | ADR `process` |
| 13e | Quality attributes: users and load, availability (RTO/RPO), latency, data residency and retention, offline/devices, change rate | defaults of round 4d | ADR `architecture` (quality attributes) |
| 14 | Agents: does the project contain agents, MCP servers or chat channels? Platform self / aws / hybrid; channels Telegram and/or WhatsApp; RAG store (pgvector or Bedrock Knowledge Base); AWS region and inbound auth when aws or hybrid | none | ADR `agent-platform`, `rag`, `channels`; scaffolder `--agents --platform --channels`, `.sdlc/components.json` |
| 15 | Start architecture: approve the baseline (components, placement guide, diagram) made from all answers above | the architect's proposal | ADR `architecture-baseline`, `docs/architecture/model.json` `status: approved` |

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

## Make the start architecture (after the answers, before the workflow)
Every answer above is a separate ADR; the baseline joins them into one architecture that the whole flow follows. Run the skill `architecture`, step *baseline*: the agent `architect` proposes and the main session writes the model (`docs/architecture/model.json`), the overview with context, quality attributes, placement guide, data and trust boundaries, and the archify diagram; a short round table challenges it; the user approves it (`status: approved`, ADR `architecture-baseline`). Reconfiguring later (a superseded ADR that changes a component, a store, an integration or a quality attribute) updates the baseline in the same way.

## Generate the project workflow (last step of every setup)
Directly after the answers are recorded, write the workflow **this** application follows, so every later phase knows what to do, skip or add:
1. `.sdlc/project.json` gets a `workflow` block, e.g.:
```json
"workflow": {
  "phases": { "prototype": "per-feature", "gxpTrack": "on:batch-release,audit-trail", "mobile": "expo", "release": "kubernetes" },
  "integrations": [{ "system": "sap-s4", "guardrail": "guardrail-sap-s4", "style": "rest", "firstFeature": null }],
  "routing": { "specs": "jira-software", "discovery": "jira-product-discovery" },
  "extraApprovals": ["design"],
  "productionGate": ["user", "qa:validation-package"]
}
```
2. `docs/memory/components/project-workflow.md`: the phase table of `sdlc-flow` rewritten for this project, with the approved architecture baseline as the reference for placement in every feature, — per phase what runs, which tracks apply (GAMP 5, prototype, integrations, mobile), where the output goes (routing) and who approves. Render it as an archify workflow diagram next to it.
3. `sdlc-flow` reads this file at the start of every feature; changing an answer later re-runs this step (supersede the ADR, regenerate the workflow).
4. Show the user the generated workflow and ask for approval before the first `/sdlc:feature`.

## Routing — where each SDLC action goes
| Action | repo docs | Claude Docs | Jira Software | Jira Product Discovery |
|---|---|---|---|---|
| Brainstorm outcome | `docs/specs/<f>.md` draft | doc draft | — | Idea with problem, impact, evidence |
| Approved spec | `docs/specs/<f>.md` | doc + repo copy | Epic + description, repo copy | Idea → "promote" to Software epic |
| Units (phase 4) | `docs/plans/<f>/` | repo | Story per unit, criteria as checklist, repo plan | — |
| Progress | PR / commits | — | transitions + PR links | delivery status from epic |
| ADRs, threat model, validation | always in the repo (`docs/`, `validation/`) | linked | linked | linked |
The repo always keeps the authoritative, traceable copy (ADRs, URS, scenarios); external tools carry the collaboration view. Use the Atlassian / Claude Docs connectors when this session has them; if a write tool is missing, prepare the content and ask the user to create it (never fake a link).

## Existing-project onboarding
1. **Scan**: graphify on the repo; detect languages, frameworks, databases, CI, containers, IdP; map them to guardrails (`deps-map.json`, catalog). A `package.json` server without TypeScript or a server framework, or plain JavaScript pages, ⇒ propose guardrail-node-javascript. Report coverage gaps.
2. **Reverse-document**: the architecture model and overview in the same format as a new project (`node scripts/architecture.mjs init`, then the skill `architecture`, step *baseline*: responsibilities, owned data, the dependencies the code really has), archify architecture diagram, `docs/memory/components/*.md` per component (contract, dependencies), ADRs with status `accepted (existing)` for decisions already embodied in the code. Dependencies that should not exist become backlog items; the model keeps `enforce: "warn"` until the baseline is approved.
3. **Import requirements**: from the chosen source — Jira (epics/stories via JQL), Confluence or Claude Docs pages (PRD, URS), or a URL the user gives — into `docs/specs/` and, for GxP, `validation/requirements/urs.yaml`, each item linked to its source.
4. **Baseline quality**: run the kit's checks in report mode (tests, coverage, scans, audit); record the gaps as backlog, not as failures to fix silently.
5. **Adopt gradually**: hooks and guardrails apply to new and changed code; legacy code is brought up to standard when it is touched (rebuild-not-patch).

## Rules
- Each question shows options, the recommendation and consequences (security, cost, lock-in).
- Never write to Jira, Confluence or Claude Docs without the user's approval of the target project/space.
- Secrets (tokens for Jira, MCP servers) never go into files; use the connectors or the secret store.
