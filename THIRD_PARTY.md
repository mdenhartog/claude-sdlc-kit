# Third-party components and licences

Rule of this kit: **only free open-source components with a verifiable licence.** Checked on 2026-10-24 via the GitHub API and the READMEs.

## Shipped in this repository (copied)

| Skill | Source | Licence |
|---|---|---|
| archify | tt-a1i (Archify) | MIT — see `plugins/sdlc/skills/archify/LICENSE` + `THIRD_PARTY_NOTICES.md` |
| helm-chart-builder | alirezarezvani/claude-skills | MIT (skill frontmatter) |
| karpathy-guidelines | community | MIT (skill frontmatter) |
| graphify | from Ignite.io, made cross-platform (bash setup block for Linux, macOS and Git Bash); upstream licence still to be confirmed before this repository is made public | — |
| web-design-guidelines, react-native-skills | vercel-labs/agent-skills @ 063bee9 (no Claude marketplace, therefore vendored; see `NOTICE.md` per skill). Note: web-design-guidelines fetches its rules from raw.githubusercontent.com/vercel-labs/web-interface-guidelines (MIT) at every review | MIT |
| security-reviewer, blackbox-pentest, guardrail-llm (formerly coding-guardrail), monitoring-alerting-expert, integration-expert | own skills from Ignite.io | own work |

## Enabled per project (not copied; plugin marketplaces in the template's `.claude/settings.json`, pinned where the source allows it)

| Plugin/skill | Repository | Pin | Licence | Use |
|---|---|---|---|---|
| superpowers | obra/superpowers (its own `superpowers-dev` marketplace) | tag `v7.0.1` | MIT | SDLC backbone |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | tag `v2.15.0` | MIT | design-system data (phase 3); use only `ui-ux-pro-max` + `design-system` |
| frontend-design | anthropics/claude-plugins-official | official marketplace | Apache-2.0 | aesthetics while building |
| expo | expo/skills | **unpinned** (no tags published) | MIT | Expo Router, EAS |
| claude-hud | jarrodwatts/claude-hud | tag `v0.13.0` | MIT | session monitoring in the status line (context, tools, agents, todos); no network calls |
| Playwright MCP | microsoft/playwright-mcp | exact npm version in `.mcp.json` | Apache-2.0 | browser automation |

Note: the official `superpowers-marketplace` cannot be pinned (its plugin source follows the default branch), so the template registers the `obra/superpowers` repository itself at a release tag.

## Installed globally by a kit script

| Tool | Repository | Pin | Licence | Configuration |
|---|---|---|---|---|
| gstack | garrytan/gstack | commit `00100f1` (version 1.91.186.0) via `scripts/install-gstack.mjs` | MIT | telemetry off, update check off, no auto-upgrade, no team mode, no global Stop/plan hooks, design detector off; only the skills listed in `sdlc-flow` §External skills are used; its "/browse for all browsing" CLAUDE.md rule is not added. Requires Bun ≥ 1.4.2 and Git Bash. |

## Added to generated projects by the scaffolder (latest compatible versions)
Besides the stack itself (FastAPI, React, Vite, Tailwind, Playwright, …), the GAMP 5 option adds `yaml` (eemeli/yaml, ISC, no dependencies) for reading the scenario files; Bitbucket projects release with `commit-and-tag-version` (ISC, pinned in the pipeline).

Every generated project lints its Markdown with `markdownlint-cli2` (DavidAnson, MIT; pre-commit hook and CI step, version pinned like the other hook revisions).

## Added by the agent platform components (latest compatible versions, licences checked 2026-11-08 on PyPI and npm)
The versions are not pinned in the templates: `uv add` resolves the newest compatible release and `uv.lock` records it. `plugins/sdlc/guardrails/stack.json` tracks the libraries, their licences and the last checked version (`node scripts/check-stack.mjs`, skill `stack-upgrade`); a licence outside its allowed list stops an upgrade.

| Library | Licence | Use |
|---|---|---|
| bedrock-agentcore (AWS) | Apache-2.0 | AgentCore runtime app, memory integration, A2A helper |
| strands-agents (AWS) | Apache-2.0 | agent framework |
| mcp (Model Context Protocol Python SDK) | MIT | MCP servers (2.x) |
| a2a-sdk | Apache-2.0 | agent-to-agent protocol (through the `bedrock-agentcore[a2a]` extra) |
| boto3 / botocore | Apache-2.0 | AWS API calls |
| aws-cdk-lib, constructs, aws-cdk (CLI) | Apache-2.0 | infrastructure as code for AgentCore, Bedrock, S3 Vectors |
| httpx2 (pydantic) | BSD-3-Clause | HTTP client of the channel gateways; test client of Starlette |
| FastAPI, Starlette, uvicorn, pydantic | MIT, BSD-3-Clause, BSD-3-Clause, MIT | web layer of agents and gateways |
| ruff, pyright, bandit, pytest, pip-audit | MIT, MIT, Apache-2.0, MIT, Apache-2.0 | checks of every component |
| pytest-testmon | MIT (PyPI metadata, checked 2026-11-11) | in the backend of generated projects: runs only the tests a change affects (`node scripts/check.mjs unit`) |

Not used on purpose: python-telegram-bot (LGPL-3.0): the Telegram and WhatsApp gateways call the official HTTP APIs directly. Telegram and WhatsApp themselves are third-party services with their own terms; WhatsApp needs a Meta business account.

## Optional local models
| Tool | Licence | Use |
|---|---|---|
| Ollama | MIT | local model for light tasks via its Anthropic-compatible API (`scripts/claude-local.mjs`) |
| LiteLLM proxy | MIT (outside `enterprise/`, which is not used) | optional gateway for hybrid routing (local + Anthropic) — only with an ADR |

## Rejected

| Skill | Reason |
|---|---|
| tovimx/maestro-mobile-testing-skill | no licence, no README → replaced by the kit's own `guardrail-maestro` |
| Impeccable | overlaps with frontend-design (deliberate choice, can be added later) |
| Firecrawl | not wanted by the user (2026-10-24); web research uses Claude's built-in web search |

## Known accepted risks in generated projects
| Advisory | Where | Handling |
|---|---|---|
| GHSA-86w9-cpqp-85rv (node-forge ≤ 1.4.0, no patch) | Expo CLI tooling in Expo projects | mitigated, scoped and time-boxed via `.sdlc/accepted-advisories.json` + ADR-0003 (see `templates/optional/expo/`) |
