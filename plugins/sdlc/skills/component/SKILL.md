---
name: component
description: Add an agent, MCP server, Telegram/WhatsApp channel gateway, the AWS CDK app or the Helm chart to the project, with tests, Dockerfile, compose and the latest library versions.
argument-hint: "<mcp-server|agent|channel|aws|chart> [name] [--protocol http|a2a]"
disable-model-invocation: true
---
Use the skill `agent-platform` for: $ARGUMENTS

1. Read the platform decision (ADR `agent-platform`, `docs/memory/index.md`). None yet: ask with the `decision-gate` (self, aws or hybrid; channels; RAG) and record the ADR first.
2. Check the name (lowercase kebab-case) and that `.sdlc/components.json` does not have it yet. For an agent, ask whether other agents must call it (`--protocol a2a`).
3. Run the kit's `scripts/add-component.mjs` from the claude-sdlc-kit checkout (ask for its path if you do not know it): `node <kit>/scripts/add-component.mjs --project . --kind <kind> --name <name> [--protocol a2a]`. It copies the template, registers the component, includes its `compose.yaml` and installs the **latest compatible** libraries with uv.
4. Run `node scripts/components.mjs check <name>`: the skeleton must be green (ruff, format, pyright, bandit, tests with the coverage gate).
5. Add the guardrails for the new component to CLAUDE.md and `.sdlc/project.json` (`guardrail-mcp-server`, `guardrail-strands-agents`, `guardrail-agent-memory`, `guardrail-rag`, `guardrail-a2a`, `guardrail-telegram`, `guardrail-whatsapp`, `guardrail-aws-agentcore`, `guardrail-bedrock`, `guardrail-aws-cdk`, as relevant) and an ADR line in `docs/memory`.
6. Commit the skeleton on a branch (`feat/<name>-skeleton`). Then ask the user what the component should do and continue with `/sdlc:feature` (spec, threat model, design, units, TDD): the skeleton's example tools are replaced test-first.
