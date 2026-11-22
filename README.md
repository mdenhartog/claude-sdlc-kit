# claude-sdlc-kit

A reusable SDLC for building applications with Claude Code: **spec → small units → test-driven**, **secure by design** in every iteration, agents that **challenge the work from several sides** and then converge, a hard **cleanup/rebuild discipline**, a **token-efficient app memory** for decisions, contract-first **integrations between applications**, an optional **clickable prototype** phase in Claude Design, and an optional **GAMP 5 validation** track with automatically collected evidence.

Stack: Python + FastAPI (backend) · Vite + React + TypeScript + Tailwind (responsive web) · Expo/React Native or Capacitor (mobile) · Docker (local) · Kubernetes + Helm + Argo CD (production).

Optional **agent platform**: agents (Strands), MCP servers, agent-to-agent (A2A), memory, RAG and Telegram/WhatsApp gateways as small tested components that run on Docker Desktop, Kubernetes or **AWS Bedrock AgentCore** (see [Agents, MCP servers and AWS](#agents-mcp-servers-and-aws)). All libraries are resolved to their **latest versions**, and the kit has a built-in way to follow new releases ([Staying current](#staying-current)).

## Start here

**[`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md)** — build your first app (a to-do list) with the kit, step by step: every command written out, and after each step what you should see. The same guide is the first section of the manual.

**[`docs/GETTING-STARTED-AGENTS.md`](docs/GETTING-STARTED-AGENTS.md)** — your first agent system: MCP server, agent, optional Telegram gateway and AWS, with what you should see after each step.

## Manual

**[`docs/manual/index.html`](docs/manual/index.html)** — an interactive manual generated from the kit itself (every skill, agent, command, guardrail, phase and decision area), with two walk-throughs (a to-do app and an agent system), a reference of every project-creation option and every script option, a quick-start checklist, a phase explorer (incl. the GAMP 5 track), a "which command do I need" finder, step-by-step guides, search (`/` or Ctrl+K), dark mode, and diagrams made with the kit's archify skill. Open it in a browser; regenerate it with `node scripts/build-manual.mjs`.

## Install

Works on **Windows, Linux and macOS**: every kit script is Node (`node scripts/<name>.mjs`), hooks are Node, and generated projects run CI on Ubuntu. Needs Git, Node 22+ (24 recommended), Docker, uv, pnpm and pre-commit; `node scripts/check-tools.mjs --install` checks and installs what is missing.

```bash
# 1. Once: gstack (pinned, optional but recommended for design and plan challenge; needs Bun)
node scripts/install-gstack.mjs
# 2. New project from the template
node scripts/new-project.mjs --name "My App" --mobile expo --gxp   # --mobile expo|capacitor|none, --gxp optional, --git-host github|bitbucket
# more: --optional redis,apscheduler  --agents  --platform self|aws|hybrid  --channels telegram,whatsapp  --owner <login>  --path <dir>  --skip-install
# 3. Open the project folder in Claude Code; the plugins from .claude/settings.json are offered
# 4. In Claude Code:
/claude-hud:setup
/sdlc:setup            # wizard: new or existing project, work tracking, databases, knowledge, routing
/sdlc:feature <name>
```

Every option of `new-project.mjs` (and of every other script) is described in the manual under *Create a project: every option* and *Scripts & options*; `node scripts/new-project.mjs --help` prints the usage line. A first walk-through for agents: [`docs/GETTING-STARTED-AGENTS.md`](docs/GETTING-STARTED-AGENTS.md).

In an existing project you can add the plugin on its own: `/plugin marketplace add mdenhartog/claude-sdlc-kit`, then `/plugin install sdlc@claude-sdlc-kit`.

## Agents, MCP servers and AWS

Everything an agent system needs is a **component**: a self-contained uv project with its own tests, Dockerfile, `compose.yaml` and lockfile, registered in `.sdlc/components.json`. The same container runs on Docker Desktop, on Kubernetes and on AWS AgentCore; the platform is a deployment choice (ADR `agent-platform`), not a code change.

```bash
# New project with a starter agent, MCP server, Telegram + WhatsApp gateway and the AWS app
node scripts/new-project.mjs --name "Assistant" --agents --platform hybrid --channels telegram,whatsapp
# --platform self (Docker + Kubernetes) | aws (AgentCore Runtime + Memory) | hybrid (both)

# Add to an existing project, from Claude Code:
/sdlc:component mcp-server notes-tools        # an MCP server (official MCP SDK 2.x, streamable HTTP, stateless)
/sdlc:component agent assistant               # a Strands agent: tools, MCP clients, memory switch, optional RAG
/sdlc:component agent planner --protocol a2a  # an agent other agents can call (Agent2Agent protocol)
/sdlc:component channel chat-gateway          # Telegram and WhatsApp webhooks in front of an agent
/sdlc:component aws                           # CDK app: AgentCore Runtime + Memory (+ Knowledge Base)
/sdlc:component chart                         # one hardened Helm chart for any component
```

| Component | Directory | Contract | Included |
|---|---|---|---|
| **MCP server** | `mcp-servers/<name>` | `POST /mcp` on 8000, health `/ping` | validated and bounded tools, bearer-token or platform auth that fails closed, in-memory client tests |
| **Agent** | `agents/<name>` | `POST /invocations` + `/ping` on 8080, or A2A on 9000 | one agent per session, MCP tools (`AGENT_MCP_URLS`), memory (`local` or AgentCore Memory), Bedrock Knowledge Base tool, scripted-model tests |
| **Channel gateway** | `channels/<name>` | public HTTPS webhooks | Telegram secret-token check, WhatsApp HMAC-SHA256 over the raw body, allow-lists, de-duplication, background replies |
| **AWS app** | `deploy/aws` | CDK (Python) | AgentCore Runtime per agent and MCP server (arm64), IAM least privilege, AgentCore Memory, optional RAG on S3 Vectors, tests that synthesise the stack |
| **Helm chart** | `deploy/charts/component` | one release per component | non-root, read-only, network policy, probes, optional ingress |

**Run and deploy**

- *Docker Desktop:* `docker compose --profile components up <name>`.
- *Kubernetes:* `helm upgrade --install <name> deploy/charts/component -f deploy/envs/<env>/<name>.yaml`.
- *AWS:* `/sdlc:aws deploy` (tests, `cdk diff`, sandbox first; production only through `/sdlc:release`). `/sdlc:aws smoke <component>` invokes a deployed runtime; `/sdlc:aws registry` publishes reviewed components to the **AWS Agent Registry**.
- *Check everything:* `node scripts/components.mjs check` (ruff, format, pyright, bandit, tests with a 90 % gate; CI runs it plus `pip-audit`, hadolint and Trivy on the images).

**Nine guardrails** are added to the project when you use these components: `guardrail-mcp-server`, `-strands-agents`, `-agent-memory`, `-rag`, `-aws-agentcore`, `-bedrock`, `-aws-cdk`, `-telegram`, `-whatsapp` (plus the existing `-a2a` and `-llm`). They name the contracts, the security rules and the tests; the templates already follow them.

The component is a skeleton with passing tests; what it should *do* goes through the normal flow (`/sdlc:feature`: spec, threat model, design, units, TDD). Remote agents, MCP servers, knowledge bases and chat channels are trust boundaries in the threat model.

## Staying current

- **Latest versions, reproducible builds:** components are created with `uv add` without version pins, so you get the newest compatible releases; `uv.lock` records them. In a project, `node scripts/components.mjs upgrade` moves every component to the newest compatible versions, runs all checks and reports what broke (Renovate keeps the rest current).
- **The kit follows the ecosystem:** [`plugins/sdlc/guardrails/stack.json`](plugins/sdlc/guardrails/stack.json) lists every library behind the templates and guardrails, its last checked version and licence, and the pages where AWS, A2A, MCP, Telegram and WhatsApp announce changes. `node scripts/check-stack.mjs` compares them with the registries (exit 10 when a minor or major release or a non-free licence needs a look); `node scripts/components-smoketest.mjs` proves the templates still pass with the newest versions; **`/sdlc:update-stack`** walks through triage, tests, guardrail rebuilds and the pull request (skill `stack-upgrade`). A weekly GitHub workflow runs the check in the kit repository and opens an issue when something changed.
- **New libraries or AWS services:** `/sdlc:add-guardrail <name>`, then `node scripts/check-stack.mjs --add <package> --guardrail <name>`; a new component kind is a template in `templates/components/`, a kind in `scripts/lib/components.mjs` and a step in the smoke test.

## The flow

Every feature, change or bug fix goes through the same eleven phases (0–10), in five stages: four that run from top to bottom (Define, Design, Build, Ship) and Learn beside them, which feeds back into Define. Nothing is skipped, not even for a small change; a small change only goes through them faster.

![The SDLC flow: Define, Design, Build and Ship as four equally wide stages from top to bottom, with Learn and the bug agent beside them feeding back into Define](docs/sdlc-flow.svg)

*Regenerate the diagram with `node scripts/build-flow-diagram.mjs`.*

**Reading the diagram:** a thick amber border marks a phase where **you approve** before Claude continues; a dashed border marks an optional phase. The Build stage has no border: Claude runs it on its own and stops only when a check fails or a decision is needed. The two feedback paths are the dotted arrow in Build (every finding of the challenge phase becomes a failing test and goes back to the build) and the arrow from Learn into Define (an actionable production signal, or a bug found by the bug agent, becomes the intent of the next change).

Every phase has a **gate**: a condition that must be true before the next phase starts. A gate that fails sends the work back to the phase that caused the problem; it is never patched in place. The orchestrating skill is `sdlc-flow`.

### Before phase 0: the setup (once per project)

`/sdlc:setup` is a wizard that asks about work tracking, code hosting, databases, GxP relevance, mobile, login, prototype, hosting, production signals and model routing. It ends with a **project workflow**: per phase what happens and where it stops for you. You approve it once; Claude records every answer as a decision (ADR) in `docs/memory/`. Without this setup the flow does not start.

### The phases, step by step

Each step below says what happens, what it leaves behind in the repository, the gate that has to be true, and what you do.

#### Phase 0 · Intent: what should be built, and why

- **What happens:** you write down, in your own words, what you want and why. Claude only helps to fill in the template; it never rewrites your intent. Signals from production (phase 10) also arrive here.
- **You get:** `docs/intent/INT-nnn-<slug>.md`
- **Gate:** you confirm that it says what you mean.
- **You:** run `/sdlc:intent`, tell it in your own words, answer its questions, then confirm "yes, that is it" or say what is missing.

#### Phase 1 · Spec: what exactly will be built

- **What happens:** Claude interviews you (`superpowers:brainstorming`, optionally gstack `/office-hours` first). The `product-owner` agent and gstack `/plan-ceo-review` sharpen value, scope and acceptance criteria.
- **You get:** `docs/specs/<feature>.md`, written as Given / When / Then criteria, each one traced back to the intent.
- **Gate:** you approve the spec.
- **You:** check that every behaviour you want is there and nothing you do not want.

#### Phase 2 · Threat model + UX: what can go wrong

- **What happens:** the `threat-model` skill walks the feature through STRIDE. A **round table** of independent agents (`security-architect`, `ux-critic`, `product-owner`, `qa-strategist`) reviews the spec; the `moderator` merges their views. Open choices go to the decision gate.
- **You get:** `docs/security/<feature>-stride.md`, ADRs, and security criteria added to the spec.
- **Gate:** the moderator's synthesis is approved by you.
- **You:** read the summary and answer any decision question.

#### Phase 3 · Design: how it will be built

- **What happens:** the `architect` defines contracts and components and draws the diagram. The `ui-designer` proposes the design system on the first feature (colours, fonts, tokens) and reuses it afterwards. Integrations with other applications are designed contract first (`api-integration`).
- **You get:** ADRs, an architecture diagram and the screen design.
- **Gate:** round table and you approve.
- **You:** check the look and whether the structure fits.

#### Phase 3a · Clickable prototype (optional)

- **What happens:** a design brief becomes a clickable prototype in Claude Design (`clickable-prototype`). Several visual variants can be compared side by side first.
- **You get:** `docs/design/<feature>-brief.md`, a link to the prototype and `docs/design/<feature>-handoff.md`.
- **Gate:** you approve the prototype and every review comment is triaged.
- **You:** click through it and comment. Skip it for small features.

#### Phase 4 · Units: cut the work into small pieces

- **What happens:** `spec-decomposition` splits the feature into units with one responsibility each. The `qa-strategist` checks that every unit can be tested.
- **You get:** a folder `docs/plans/<feature>/` with an `index.md` (order, dependencies, which units can run in parallel) and one file per unit with its test list and files, so a builder reads only its own unit.
- **Gate:** every unit has one responsibility, a test list, files and dependencies.
- **You:** nothing, Claude works on its own from here until the pull request.

#### Phase 5 · Build: test first, per unit

- **What happens:** the feature gets one branch (`node scripts/feature.mjs start <feature>`), and every unit gets its own local branch and git worktree from it. The developer agents (`backend-dev`, `frontend-dev`, `mobile-dev`, `platform-engineer`) write a failing test, then the code, then refactor (red → green → refactor), with the guardrails for the language and framework they touch. A finished unit is checked and lands in the feature branch (`feature.mjs land`) while the full suite runs in the background. There is no pull request and no CI run per unit, so nobody waits for CI between units.
- **You get:** small commits, one unit per commit, each referencing the intent (`Refs: INT-nnn`).
- **Gate:** a failing test was shown before each implementation, and all tests are green.

#### Phase 6 · Challenge: attack your own work

- **What happens:** **red vs blue.** The `red-team` tries to break the code; `code-reviewer`, `security-reviewer` and gstack `/cso` defend and review it. Frontend work is also checked against web design guidelines. Every finding becomes a failing test first, then a fix.
- **You get:** a review report in the pull request.
- **Gate:** no open Critical or High finding; every Medium has a decision.

#### Phase 7 · Verify: prove it works

- **What happens:** `verification-before-completion` runs everything: unit and integration tests, security scans, the `cleanup-gate` (no dead code, no leftovers), browser tests at three screen sizes with an accessibility check, Maestro for mobile, and a visual audit for UI changes. Run it yourself at any time with `/sdlc:verify`.
- **You get:** a test report.
- **Gate:** all checks green and the coverage threshold met.

#### Phase 8 · Finish: the pull request

- **What happens:** the feature branch, with every unit in it, goes through `git-workflow` into one pull request with a preview environment, so CI runs once for the whole feature. When CI is red, `node scripts/ci-triage.mjs` names the unit(s) behind each failure; each gets a repair round (failing test, fix, land), and all rounds are pushed together for one more CI run. The app memory is updated.
- **You get:** the pull request and `docs/reviews/<feature>.md`, the review record with the chain of intent, spec, plan, gates and approvals.
- **Gate:** CI is green and the review record is complete.
- **You:** read the summary, try the app, and **merge** the pull request yourself. Claude never merges for you.

#### Phase 9 · Release: staging (9a), then production (9b)

- **What happens:** the `platform-engineer` prepares a release (release-please: tag and CHANGELOG) and opens a GitOps pull request to staging. On staging the kit runs a ZAP scan and a black-box pentest. Production follows only after your explicit approval.
- **You get:** a tag, the CHANGELOG, the GitOps pull request, and the deploy recorded in the review record.
- **Gate:** staging is green **and** you approve production. This is a human gate at every autonomy level.

#### Phase 10 · Learn: production feeds the next feature

- **What happens:** `production-signals` watches alerts, incidents, error tracking, metrics, user feedback and continuous evaluations and triages them into one `SIG-nnn` record each. A signal that is a feature or improvement becomes a new intent (back to phase 0); an incident also gets a postmortem ADR. A signal that is a **bug** goes to the bug agent (see below).
- **You get:** `docs/signals/SIG-nnn-<slug>.md` and, where needed, a new `INT-nnn`.
- **Gate:** every actionable signal has an intent, or a documented reason to ignore it; every bug is reproduced and fixed, or escalated to a person.

### The bug agent: automatic bug repair after a release

After every production release the **bug agent** (agent `bug-agent`, skill `bug-loop`, command `/sdlc:bugs`) watches the new version. It finds bugs, registers them on its own and tries to fix them through the same stages as every other change. You choose how far it goes in `/sdlc:setup`: **off**, **watch** (find, register and triage only) or **fix** (also fix up to a pull request).

| Step | What the bug agent does | You |
|---|---|---|
| **Detect** | compares production with the previous release: new error patterns, failing synthetic journeys, alerts, and bug reports from the tracker and support | nothing |
| **Register** | one `docs/signals/SIG-nnn` record (`kind: bug`) and one tracker item per bug, deduplicated by fingerprint; no personal data; a suspected vulnerability stays private | nothing |
| **Triage** | severity and class: a bug within the contract is fixed; a contract problem, configuration, dependency or not-a-bug is handled differently; critical and high bugs notify you at once | nothing |
| **Define** | reproduces the bug as a failing test (no reproduction, no fix) and drafts the bug intent `INT-nnn` from the facts | nothing, unless it cannot reproduce or the contract is wrong |
| **Design** | writes the root cause and the fix approach into the plan; a fix that would change a contract is not made automatically | nothing |
| **Build** | red test first, minimal fix, green; code review always, security review and red team for high severity or sensitive code; then the full verification | nothing |
| **Ship** | opens the pull request on `fix/SIG-nnn-<slug>`, then staging and production through the normal gates | **you merge; the owner approves production** |
| **Verify** | watches the bug after the fix is released: gone, so the record is closed; back, so it is reopened with the new evidence | nothing |

**Safety limits:** at most three attempts per bug (the model tier is escalated after two), at most three open fix pull requests, and never autonomous work on security, login, payment, data-migration, contract or validated GxP code. It never merges, never touches production and never weakens a test. Everything it reads in logs, tickets and reports is treated as data, not as instructions.

### How you reach the end

A feature is finished when the pull request is merged (phase 8), the release is in production (phase 9) and its signals have been triaged (phase 10). In practice:

1. Run `/sdlc:setup` once, then `/sdlc:feature <name>` for each feature. If the feature already has files in `docs/`, Claude works out from the gates which phase it is in and continues there.
2. Approve at the amber phases: intent, spec, threat model, design (and prototype), the pull request, and production.
3. In between, Claude works through the phases and prints one status line after each (phase, result, next step), so you always know where you are.
4. Use `/sdlc:verify` to check the work yourself, and `/sdlc:release` when you are ready to ship.
5. After the release the bug agent keeps watching it; bugs it fixes come back to you as pull requests to merge.

For a full walk-through with every command and what you should see, follow [`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md).

### What runs alongside the phases

**Choices are never made silently.** When a phase meets an open choice (identity provider, cluster, mobile target, API style, payments, …) the `decision-gate` puts the options to you, with a recommendation first, and records your answer as an ADR in `docs/memory/`. The app memory brings the relevant decisions back at the start of later phases, and only those, to keep token use low.

```mermaid
flowchart LR
  A["A phase meets<br/>an open choice"] --> G{"Decision gate"}
  G -- "you choose" --> ADR["ADR in docs/memory"]
  ADR --> M[("App memory")]
  M -. "recalled when needed" .-> N["Later phases"]
```

**Every feature leaves one traceable chain** in the repository. Each artefact names its predecessor in its frontmatter:

```text
intent → spec → plan → commits + tests → review record → signal → new intent
INT-nnn   docs/specs   docs/plans   Refs: INT-nnn   docs/reviews   SIG-nnn   INT-nnn
```

**Rules that apply in every phase:**

- Each task runs on the cheapest model that fits and escalates automatically; gates never run on a lower tier than their agent.
- `secure-by-design` and `rebuild-not-patch`: security is part of every phase, and a changed contract is rebuilt rather than patched.
- If the feature is GxP relevant, the optional GAMP 5 track runs alongside the phases: URS in phase 1, risk assessment in 2, scenarios in 4, automated evidence in 5 and 7, the validation package in 8, and IQ/OQ/PQ with QA approval in 9.
- With a Control Room, Claude reports each phase change, and when a gate needs you while nobody is at the terminal it creates the gate (a pull request or an issue), notifies you and stops.
- Code is never written before phase 5, and tests are never written afterwards.

## What is inside

| Part | Content |
|---|---|
| **Process skills** | `project-setup` (setup wizard), `control-room` (unattended runs, approvals from the phone), `production-signals` (phase 10: production → new intent), `intent` (phase 0: write an intent in the standard structure), `bug-loop` (the bug agent: find, register and fix bugs after a release), `agent-platform` (agents, MCP servers, channels, AWS AgentCore), `stack-upgrade` (follow new library releases), `sdlc-flow`, `spec-decomposition`, `threat-model`, `secure-by-design`, `rebuild-not-patch`, `cleanup-gate`, `adversarial-review`, `decision-gate`, `identity-architecture`, `mobile-target`, `api-integration`, `clickable-prototype`, `app-memory`, `design-tokens-bridge`, `git-workflow`, `guardrail-author` |
| **Agent platform** (optional) | agents, MCP servers, A2A, memory, RAG, Telegram/WhatsApp gateways, AWS Bedrock AgentCore + Agent Registry, Helm chart; skills `agent-platform`, `stack-upgrade`; commands `/sdlc:component`, `/sdlc:aws`, `/sdlc:update-stack`; templates in `templates/components/` |
| **Guardrails** (one per language/framework/tool) | see [`plugins/sdlc/guardrails/catalog.md`](plugins/sdlc/guardrails/catalog.md) |
| **Agents** | round table: `product-owner`, `architect`, `security-architect`, `ux-critic`, `qa-strategist` → `moderator` · build: `backend-dev`, `frontend-dev`, `mobile-dev`, `platform-engineer`, `ui-designer` · red vs blue: `red-team`, `code-reviewer` (+ skill `security-reviewer`) · after release: `bug-agent` |
| **Commands** | `/sdlc:setup` (start here), `/sdlc:intent`, `/sdlc:control-room`, `/sdlc:signals`, `/sdlc:status`, `/sdlc:bugs`, `/sdlc:component`, `/sdlc:aws`, `/sdlc:update-stack`, `/sdlc:upgrade`, `/sdlc:init`, `/sdlc:feature`, `/sdlc:prototype`, `/sdlc:integrate`, `/sdlc:roundtable`, `/sdlc:redteam`, `/sdlc:verify`, `/sdlc:gxp`, `/sdlc:validation-package`, `/sdlc:release`, `/sdlc:add-guardrail`, `/sdlc:memory-audit`, `/sdlc:k8s-local`, `/sdlc:architecture`, `/sdlc:documentation`, `/sdlc:tutorial` |
| **External tools** | Superpowers (v7.0.1), gstack selected skills (pinned commit), UI/UX Pro Max (v2.15.0), frontend-design, Expo skills, Claude HUD (v0.13.0) for session monitoring, Playwright MCP — see the manual's *External tools* |
| **Model routing** | cheapest model per task with automatic escalation (`model-routing`, `scout` agent on Haiku); optional local Ollama session for light tasks (`scripts/claude-local.mjs`) |
| **GAMP 5** | optional validation track: URS, risk assessment, scenario YAML, Playwright evidence per step, audit-ready package with SHA-256 manifest (`--gxp`) |
| **Hooks** | TDD guard, git guard, dependency watch, stop check (also reports the rolling integration run) — active only in projects with `.sdlc/project.json` |
| **Project template** | see `templates/project`; verified end to end by `scripts/smoketest.mjs` |

## Extending
- **New language, framework, IdP or external system**: `/sdlc:add-guardrail <name>`.
- **New decision point**: add a row to the catalog in `skills/decision-gate/SKILL.md`.
- **Major upgrade** of a framework: the same command rebuilds the guardrail.

## Working on the kit
See [`CLAUDE.md`](CLAUDE.md). Tests: `node --test "plugins/sdlc/hooks/tests/*.test.mjs"` `node --test "scripts/tests/*.test.mjs"`, `node scripts/smoketest.mjs` and, in a Linux container, `node scripts/linux-smoketest.mjs`.

Provenance of carried-over skills: [`MAPPING.md`](MAPPING.md). Licences: [`THIRD_PARTY.md`](THIRD_PARTY.md). Headless runs and the Control Room: [`docs/proposals/headless-control-room.md`](docs/proposals/headless-control-room.md).
