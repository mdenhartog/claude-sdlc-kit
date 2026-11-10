---
name: decision-gate
description: >
  Makes architectural and product choices pop up at the moment they are needed instead of being
  made silently: detects decision points (auth/IdP, database, hosting/cluster, mobile target,
  API style, design process, payments, file storage, e-mail, observability, third-party services,
  etc.) in specs, plans and code, checks app-memory for an existing ADR, and otherwise stops and
  asks the user with options, a recommendation and consequences, then records the answer as an
  ADR. Use in every SDLC phase whenever a spec, plan or change touches one of these topics.
---

# Decision gate

## How it works
1. **Detect** a decision point: a trigger from the catalog below appears in a spec, plan, code or user question.
2. **Recall**: search `docs/memory/index.md` for the `area` tag. If a valid (not superseded) ADR exists → follow it and mention it briefly ("per ADR-0007: Keycloak").
3. **No ADR** → stop work on that part and ask the question (AskUserQuestion; in a run without a person at the terminal: a decision issue on the Git host, skill `control-room`, mode question) with:
   - 2–4 options, the recommended option first marked "(Recommended)"
   - per option: what it is, consequences for security, cost, lock-in, complexity, team skills
   - what does not have to be decided now (deferral is allowed: an ADR with status `deferred` and a trigger for later)
4. **Record** via `app-memory`: new ADR + index line; activate/create the matching guardrails (`/sdlc:add-guardrail` when it does not exist yet).
5. Continue the work.

## Decision catalog
| Area | Triggers | Typical options | Consequence |
|---|---|---|---|
| architecture | new component, service, worker, split, move code, new dependency between components, data ownership, quality target (load, availability, latency, residency) | placement per skill `architecture` (existing component / shared package / adapter / new component / platform / external service) | `docs/architecture/model.json`, overview and diagram updated; ADR `architecture-baseline` superseded when the baseline changes |
| identity | login, sign in, SSO, roles, permissions, account | via `identity-architecture` (Keycloak, Okta, Entra ID, Auth0, Zitadel; session/BFF vs token) | guardrail-oauth2-oidc, -jwt, guardrail-<idp> |
| work-tracking | spec, story, epic, backlog, PRD, URS, Jira, Confluence, discovery | repo docs / Claude Docs / Jira Software / Jira Product Discovery (+ Confluence) — via `project-setup` | routing in `docs/memory/components/work-routing.md` |
| database | store, history, search, reporting, embeddings, RAG, vector, measurements, time series | PostgreSQL (default); vector: pgvector / Qdrant / Weaviate; time series: TimescaleDB / InfluxDB / QuestDB | guardrail-sqlalchemy-alembic, guardrail-pgvector, guardrail-timescaledb |
| knowledge | knowledge base, wiki, MCP server, company docs | none / MCP server(s) read-only / graphify | `.mcp.json` or connector, security review |
| mobile-target | app, iOS, Android, offline, push | via `mobile-target` (Expo / Capacitor / responsive web/PWA only) | guardrail-expo-react-native / -capacitor, -maestro |
| design-process | prototype, mock-up, clickable demo, share a design | no prototype / prototype in Claude Desktop (route A) / prototype built by Claude Code (route B) | skill `clickable-prototype` |
| api-style | integration, connect, API, other application, webhook, event, gRPC, agent-to-agent, A2A, delegate to an agent | via `api-integration` (REST+OpenAPI / gRPC / events+AsyncAPI / webhooks / A2A) + auth (client credentials / mTLS / HMAC) | guardrail-openapi / -grpc / -async-events / -webhooks / -a2a + guardrail-api-client |
| source-control | repository, GitHub, Bitbucket, pipelines, pull request | GitHub (Actions) / Bitbucket Cloud (Pipelines) / Bitbucket Data Center (Bamboo or Jenkins) — via `project-setup` | CI and release templates, `git-workflow` |
| model-routing | tokens, cost, local model, Ollama, offline, cheaper model | routing only / + local Ollama session for light tasks / + LiteLLM gateway (hybrid) | skill `model-routing`, `scripts/claude-local.mjs` |
| hosting | production, cluster, cloud | AKS / EKS / GKE / on-prem K8s | guardrail-kubernetes, -helm |
| gitops | deploy, release | Argo CD (recommended) / Flux | guardrail-kubernetes |
| registry | image, container | GHCR / ACR / ECR / Harbor | guardrail-docker |
| async-work | background, queue, periodic | in-process (APScheduler) / Celery+Redis / K8s CronJob | guardrail-apscheduler / -celery / -kubernetes |
| cache | fast, cache, sessions | none / Redis | guardrail-redis |
| file-storage | upload, attachment, photo | S3-compatible object storage / DB / Azure Blob | new guardrail |
| email | mail, notification | SMTP provider / transactional (Postmark, SES) | new guardrail |
| payments | pay, subscription | Stripe / Mollie / Adyen | new guardrail + threat-model update |
| observability | monitoring, logging, tracing, alert | OTel + Grafana stack / Langfuse (LLM) / cloud native | guardrail-langfuse / monitoring-alerting-expert |
| agent-platform | agent, MCP server, tools for an agent, memory for an agent, AgentCore, Bedrock, run agents on Docker or Kubernetes | self (Docker, Kubernetes) / aws (AgentCore Runtime + Memory) / hybrid — via `project-setup` and `agent-platform` | skill `agent-platform`, `scripts/add-component.mjs`, guardrail-mcp-server, -strands-agents, -agent-memory, (-aws-agentcore, -bedrock, -aws-cdk) |
| rag | documents as knowledge, answer from our documents, knowledge base, embeddings for an agent | pgvector in the project database / Bedrock Knowledge Base on S3 Vectors / OpenSearch Serverless / Aurora pgvector | guardrail-rag, guardrail-pgvector or deploy/aws `rag` |
| channels | Telegram, WhatsApp, chat with the agent, messaging | none / Telegram / WhatsApp / both — channel gateway with an allow-list | `channels/<name>`, guardrail-telegram, guardrail-whatsapp |
| bug-agent | bug, defect, regression, error after release, auto-fix, hotfix | off / watch (detect, register, triage) / fix (also fix up to a pull request) — via `project-setup` | skill `bug-loop`, `setup.bugAgent` in `.sdlc/project.json` |
| llm | AI, model, chat, summarise | provider + model + data location | guardrail-llm, guardrail-pydantic-ai |
| i18n | language, translation | one language / two / more | new guardrail |
| data-retention | retain, delete, GDPR | retention per data class | threat model, ADR |
| progressive-delivery | canary, blue/green | none / Argo Rollouts | guardrail-kubernetes |
| gxp | GxP, GMP, GAMP, validation, audit trail, electronic signature, Part 11, Annex 11, batch record | not GxP relevant / GxP relevant (GAMP category 3/4/5, Part 11 and Annex 11 applicability) — confirmed by the user/QA | skill `gamp5-validation`, guardrail-gxp-data-integrity |
| accepted-risk | vulnerability without patch, exception to a guardrail | fix / mitigate + time-box / block | secure-by-design §Accepted risk |

Not in the catalog but a choice with consequences (new external service, new language, new framework)? Handle it the same way and add the area to this table through a PR on the kit.

## Rules
- Never choose silently. Not even "temporarily".
- One decision per question; related decisions go in one AskUserQuestion call (max. 4).
- Changing an earlier decision = a new ADR with `supersedes` (the rebuild rule for decisions).
