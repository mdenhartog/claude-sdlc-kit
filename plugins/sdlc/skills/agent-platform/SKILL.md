---
name: agent-platform
description: >
  Process skill for building agent systems with the kit: choosing the platform (self-hosted on Docker and
  Kubernetes, fully on Amazon Bedrock AgentCore, or both), adding agents, MCP servers and Telegram or
  WhatsApp channel gateways as components, memory, RAG, agent-to-agent calls, deployment to Docker Desktop,
  Kubernetes and AWS, publishing to the AWS Agent Registry, and keeping the libraries current. Use when the
  user wants an agent, an MCP server, a chat channel, memory, RAG or AWS Bedrock/AgentCore, runs
  /sdlc:component or /sdlc:aws, or when sdlc-flow reaches a feature that touches agents.
---

# Agent platform

The kit builds an agent system from small, separately deployable **components**, each a self-contained uv project with its own tests, Dockerfile and lockfile, registered in `.sdlc/components.json`:

| Component | Directory | What it is | Listens on (AgentCore contract) |
|---|---|---|---|
| **MCP server** | `mcp-servers/<name>` | tools for agents (official MCP SDK 2.x, streamable HTTP, stateless) | 8000 `/mcp`, health `/ping` |
| **Agent** | `agents/<name>` | a Strands agent with tools, MCP clients, memory switch and optional RAG; `--protocol a2a` makes it callable by other agents | 8080 `/invocations` + `/ping` (HTTP), or 9000 (A2A) |
| **Channel gateway** | `channels/<name>` | Telegram and/or WhatsApp webhooks in front of an agent | 8000 (public HTTPS through an ingress) |
| **AWS app** | `deploy/aws` | CDK: AgentCore Runtime per agent and MCP server, AgentCore Memory, optional Bedrock Knowledge Base (S3 Vectors) | — |
| **Helm chart** | `deploy/charts/component` | one hardened release per component on any Kubernetes | — |

The same container runs everywhere; the platform is a deployment decision, not a code decision.

## 1. Choose the platform (decision-gate area `agent-platform`, ADR)
| Choice | Where it runs | Memory | Pick it when |
|---|---|---|---|
| **self** | Docker Desktop, Kubernetes (Helm) | `local` (bounded, in-process) or a store you add | you want control, no AWS dependency for hosting; models can still be Bedrock or another provider (`build_model`) |
| **aws** | AgentCore Runtime (one microVM per session), AgentCore Memory | `agentcore` | you want managed scaling, session isolation, identity, observability and the Agent Registry |
| **hybrid** | both; choose per environment | per environment | develop and test on Docker, run production on AgentCore (or the other way round) |
Also decided and recorded: **RAG store** (`guardrail-rag`: pgvector in the project's PostgreSQL, or a Bedrock Knowledge Base on S3 Vectors / OpenSearch Serverless / Aurora), **channels** (Telegram, WhatsApp), **inbound auth** per runtime (IAM or JWT), **region and data residency**, **model(s) and Guardrails for Bedrock**. Ask with the decision gate; recommendation first.

## 2. Create the project or add components
- New project: `node scripts/new-project.mjs --name "<Name>" --agents --platform self|aws|hybrid --channels telegram,whatsapp` (a starter MCP server called `tools`, an agent called `assistant`, optional gateway `chat-gateway`, the chart, and for aws/hybrid the CDK app; guardrails and ADR-0005 are added).
- Existing project: `/sdlc:component <mcp-server|agent|channel|aws|chart> <name>` (runs `scripts/add-component.mjs`). Libraries are added **without version pins**, so uv resolves the latest compatible releases; the lockfile makes the build reproducible.
- A component is only a skeleton with passing tests. **What it should do** goes through the normal flow: `/sdlc:feature` (intent, spec, threat model, design, units, TDD). Replace the example tools test-first.

## 3. Build rules per component (load the guardrail when you touch the code)
- MCP server: `guardrail-mcp-server` · agent: `guardrail-strands-agents`, `guardrail-agent-memory`, `guardrail-rag`, `guardrail-llm` · agent to agent: `guardrail-a2a` · channel: `guardrail-telegram`, `guardrail-whatsapp`, `guardrail-webhooks` · AWS: `guardrail-aws-agentcore`, `guardrail-bedrock`, `guardrail-aws-cdk`.
- **Agent to agent**: expose with `--protocol a2a` (Agent Card at `/.well-known/agent-card.json`, signed per `guardrail-a2a`); call another agent through a tool that uses the A2A client, treating its output as untrusted. **Agent to tools**: `AGENT_MCP_URLS` for servers you host (https, or http inside the cluster) with `AGENT_MCP_TOKEN`; for MCP servers on AgentCore `AGENT_MCP_RUNTIME_ARNS` (SigV4, set by the CDK app). Remote agents and MCP servers are trust boundaries in the threat model.
- **Who may call an agent**: `AGENT_AUTH_MODE=token` (default; bearer token `AGENT_AUTH_TOKEN`, 32+ characters, which the scaffolder generates into `.env`) when self-hosted, `platform` on AgentCore. The channel gateway sends the same value as `AGENT_TOKEN`. An agent without a token refuses to start.
- **Memory**: `MEMORY_BACKEND=local|agentcore`; the actor id comes from the gateway or identity, never from the prompt.
- **Channels**: allow-list first (a gateway refuses to start without one); webhook secrets in the secret store; one session per chat.

## 4. Run and deploy
| Target | How |
|---|---|
| Local, Docker Desktop | `docker compose --profile components up <name>` (every component has a `compose.yaml`, included by the root `compose.yaml`); tests: `node scripts/components.mjs check` |
| Kubernetes | `helm upgrade --install <name> deploy/charts/component -f deploy/envs/<env>/<name>.yaml` (image, port, env, `envFromSecret`; ingress for gateways; IRSA annotation for AWS access; the network policy lets components call each other inside the namespace and use port 443 outbound, more ports through `networkPolicy.extraEgressPorts`); GitOps through the project's Argo CD flow (`guardrail-helm`) |
| AWS AgentCore | `cd deploy/aws && uv run cdk deploy [-c rag=true]`; `/sdlc:aws deploy` walks through bootstrap, diff and sandbox first; production only through `/sdlc:release` with the owner's approval |
Telegram and WhatsApp need a public HTTPS URL: the gateway runs behind an ingress (Kubernetes), or a tunnel during development; register the webhook as described in `channels/<name>/README.md`.

## 5. Publish to the AWS Agent Registry (`/sdlc:aws registry`)
After a component is deployed to the sandbox and reviewed, register it so other teams and agents can discover it: create (or use) a registry per environment, create a **record** per component (type MCP, Agent with its A2A card, Skills or Custom) from the component's real metadata (name, description, protocol, endpoint, owner, auth method, data classification), submit it for approval, and let a curator approve. Use the current `agent-registry-control` and `agent-registry` CLI/SDK namespaces and read `aws agent-registry-control <command> help` before the first call: the Registry is young and parameters change (`guardrail-aws-agentcore`). Never register unreviewed or undeployed components; never write secrets into a record.

## 6. Keep it current (the kit grows with the ecosystem)
- Components follow the latest releases: `node scripts/components.mjs upgrade` re-locks to the newest compatible versions, runs every check, and tells you what broke. `pip-audit` runs in CI (`components` job).
- The **kit** tracks the libraries behind its templates and guardrails in `plugins/sdlc/guardrails/stack.json`: `/sdlc:update-stack` (skill `stack-upgrade`) compares them with the latest releases, proves the templates still pass with them (`node scripts/components-smoketest.mjs`), rebuilds affected guardrails, and records what was checked. New AWS features are found through the `watch` list (AgentCore developer guide, Agent Registry, Knowledge Bases, A2A, MCP, Telegram and WhatsApp changelogs).
- A new library or service that no guardrail covers triggers `/sdlc:add-guardrail` (the dependency-watch hook suggests it).

## Rules
- Production only through the release process; sandbox first; no credentials in files; every new component gets its guardrails active in CLAUDE.md and an entry in `docs/memory`.
- A change of platform is a new ADR that supersedes the old one.
