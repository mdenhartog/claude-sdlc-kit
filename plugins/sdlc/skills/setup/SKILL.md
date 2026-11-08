---
name: setup
description: Start here — setup wizard for a new or existing project. Asks the complete questionnaire (work tracking, databases incl. vector and time series, knowledge MCP servers, GAMP 5, mobile, identity, prototype, design style and brand assets, integrations, hosting, autonomy), creates guardrails for unknown systems, and generates the project workflow the whole SDLC follows.
argument-hint: "[new | existing | reconfigure]"
disable-model-invocation: true
---
Run the skill `project-setup` ($ARGUMENTS; empty = ask question 0).

1. Determine the situation (new / scaffolded / existing / reconfigure).
2. Existing codebase: run the onboarding (scan, reverse-document, import requirements, baseline) before asking the questionnaire.
3. Go through the complete questionnaire top to bottom (max. 4 questions per round, recommendation first). The GAMP 5 question is always asked.
4. For every system to integrate with that has no guardrail: research it on the web, ask the user what research cannot answer, and create `guardrail-<system>` with `guardrail-author`.
5. Record ADRs, the `setup` block and the routing; propose config changes (compose images, `.mcp.json`, guardrails) as a diff and apply after approval.
6. Generate the project workflow (`workflow` block + `docs/memory/components/project-workflow.md` + diagram) and ask the user to approve it.
7. Finish with the tooling and plugin checks from `/sdlc:init` and report the next step (`/sdlc:feature <name>`).
