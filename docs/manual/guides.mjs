// Hand-written manual content. Reference data (skills, agents, commands, guardrails, phases,
// decisions) is read from the kit itself by scripts/build-manual.mjs, so it never goes stale.
// Text uses a small Markdown subset: `code`, **bold**, [link](url) and "- " lists.

export const principles = [
  { title: "An agentic lifecycle, not a relay race", body: "The flow is a loop: intent → spec → plan → code + tests → review record → production signal → new intent. Agents do the work with context and skills; executable gates and continuous evals decide; people own intent and approvals." },
  { title: "Spec to small units, test first", body: "Every feature starts as a spec with Given/When/Then criteria, is cut into single-responsibility units and is built red → green → refactor. The TDD-guard hook blocks production code without a test." },
  { title: "Secure by design, every iteration", body: "Threat model per feature, guardrails per language, scans on every commit, PR and release. Accepted risks only mitigated, scoped and time-boxed." },
  { title: "Challenged from several sides", body: "A round table of independent reviewers for specs and designs, red vs blue for code. A moderator merges the findings into one decision you approve." },
  { title: "Rebuild, don't patch", body: "When a contract changes, the unit is rebuilt from a new spec and new tests and the old one is deleted — no flags, no bolted-on parameters." },
  { title: "Decisions pop up and are remembered", body: "Open choices stop at the decision gate and become ADRs in `docs/memory/`. Only the relevant memory items are loaded per task." },
  { title: "Evidence when it matters", body: "For GxP functions the GAMP 5 track turns every scenario run into audit-ready evidence; people review and sign in the QMS." },
];

export const quickstart = [
  { title: "Install the tools (once)", body: "Git, Node 24+, Docker (Desktop on Windows/macOS, Docker Engine on Linux), uv, pnpm and pre-commit. Every kit script is Node, so the same commands work on Windows, Linux and macOS; the scaffolder tells you what is missing.", code: "# Windows\nwinget install --id astral-sh.uv -e\n# Linux / macOS\ncurl -LsSf https://astral.sh/uv/install.sh | sh\n# everywhere\nnpm install -g pnpm\nuv tool install pre-commit" },
  { title: "Get the kit", body: "Clone the private kit repository once; it is also the plugin marketplace.", code: "gh repo clone mdenhartog/claude-sdlc-kit\ncd claude-sdlc-kit" },
  { title: "Install gstack (pinned, once)", body: "Design and plan-challenge skills used in phases 1, 3, 6 and 7. Needs Bun ≥ 1.4.2; the script pins a reviewed commit and switches off telemetry, update checks and global hooks.", code: "# Bun - Windows: winget install --id Oven-sh.Bun -e   Linux/macOS: curl -fsSL https://bun.sh/install | bash\nnode scripts/install-gstack.mjs" },
  { title: "Scaffold a project", body: "Choose the mobile target, whether the project needs the GAMP 5 track, and GitHub or Bitbucket (Bitbucket gets Pipelines instead of GitHub Actions). Free ports are picked automatically.", code: "node scripts/new-project.mjs --name \"My App\" --mobile expo --gxp --git-host github" },
  { title: "Open it in Claude Code", body: "Open the new folder in Claude Code (desktop app or terminal) and trust the plugins listed in `.claude/settings.json` (sdlc, superpowers, frontend-design, ui-ux-pro-max, expo)." },
  { title: "Turn on session monitoring", body: "Claude HUD shows context use, active tools, running agents and todos below your input. Run its setup once.", code: "/claude-hud:setup" },
  { title: "Run the setup wizard", body: "`/sdlc:setup` asks whether the project is new or existing, where the work lives (repo docs, Claude Docs, Jira Software, Jira Product Discovery, Confluence), which databases (PostgreSQL, pgvector, TimescaleDB, …) and knowledge MCP servers you need, always asks the GAMP 5 question, asks which systems to integrate with (creating guardrails for unknown ones), and ends with the workflow for this project for you to approve.", code: "/sdlc:setup" },
  { title: "Build your first feature", body: "Describe what you want in plain words. The flow takes you through spec, threat model, design, units, TDD, challenge and verify.", code: "/sdlc:feature notes: users can create and list notes" },
  { title: "Check everything", body: "Before a PR, or whenever you want certainty.", code: "/sdlc:verify" },
];

export const guides = [
  {
    id: "existing-project",
    title: "Adopting the kit in an existing codebase",
    summary: "Scan the code, document what is there, import requirements, then improve as you go.",
    steps: [
      { title: "Start the wizard", body: "In the existing repository run `/sdlc:setup existing`." },
      { title: "Scan", body: "graphify builds a knowledge graph; the wizard detects languages, frameworks, databases, CI and identity provider and maps them to guardrails, reporting the gaps." },
      { title: "Reverse-document", body: "An archify architecture diagram, a component file per component in `docs/memory/components/`, and ADRs marked *accepted (existing)* for decisions already in the code." },
      { title: "Import requirements", body: "From Jira (epics and stories), Confluence or Claude Docs pages (PRDs, URS) or a URL you give — into `docs/specs/` and, for GxP, `validation/requirements/urs.yaml`, each linked to its source." },
      { title: "Baseline", body: "The kit's checks run in report mode; gaps become backlog items instead of silent fixes. Hooks and guardrails apply to new and changed code; legacy code improves when it is touched." },
    ],
  },
  {
    id: "first-feature",
    title: "Your first feature, step by step",
    summary: "What happens in every phase and what you are asked to do.",
    steps: [
      { title: "1 · Spec", body: "Claude brainstorms with you (superpowers:brainstorming) and the product-owner agent sharpens scope and criteria. You approve `docs/specs/<feature>.md`." },
      { title: "2 · Threat model + UX", body: "STRIDE threat model, the decision gate for open choices (login? data classes?), and a round table: security-architect, ux-critic, product-owner and qa-strategist review independently; the moderator synthesises. You approve." },
      { title: "3 · Design", body: "The architect writes contracts and ADRs with an archify diagram; the ui-designer picks a design system with ui-ux-pro-max on the first feature and turns it into tokens." },
      { title: "3a · Prototype (optional)", body: "A clickable prototype in Claude Design to share and collect comments before any code — see the guide *Prototype in Claude Desktop*." },
      { title: "4 · Units", body: "`spec-decomposition` cuts the feature into units with test lists and marks which can run in parallel. The plan lands in `docs/plans/<feature>.md`." },
      { title: "5 · Build", body: "One worktree and one subagent per unit. Each criterion: failing test → minimal code → refactor → commit. The TDD guard refuses production code without a test." },
      { title: "6 · Challenge", body: "Red vs blue: red-team, code-reviewer and security-reviewer attack; every finding becomes a failing test first. Max three rounds, no open Critical/High." },
      { title: "7 · Verify", body: "`/sdlc:verify` runs everything for real: tests, coverage, linters, scans, audit, cleanup gate, Playwright on mobile/tablet/desktop with axe, Maestro on mobile, GAMP 5 runs." },
      { title: "8 · PR", body: "Conventional commits, PR template with threat-model delta and test evidence, preview environment, merge queue, squash merge — you merge." },
      { title: "9 · Release", body: "release-please, signed images with SBOM, GitOps PR to staging, ZAP and black-box pentest, then production only after your explicit approval." },
    ],
  },
  {
    id: "prototype",
    title: "Prototype in Claude Desktop (optional phase 3a)",
    summary: "Design a clickable demo, share it, collect comments, then let Claude Code generate from it.",
    steps: [
      { title: "Get the brief", body: "Run `/sdlc:prototype <feature>`. Claude Code writes `docs/design/<feature>-brief.md`: personas, screen inventory with states, the flow map, literal copy, design direction and breakpoints." },
      { title: "Route A — design it yourself", body: "Open Claude Desktop (or claude.ai), paste the brief and ask for a clickable prototype as a **Design** artifact — one artboard per screen, linked by the flow map. Iterate with the design skills there." },
      { title: "Route B — let Claude Code build it", body: "Choose `--route here`: Claude Code creates the Design artifact from the brief, has the ux-critic review it and gives you the private link." },
      { title: "Share and collect comments", body: "Sharing is your decision. Reviewers comment directly on the artifact." },
      { title: "Hand it back", body: "Run `/sdlc:prototype <feature> --import <artifact link>`. The moderator triages every comment (applied · spec change · token change · open question · rejected); the hand-off drives the units and the Playwright journeys." },
    ],
  },
  {
    id: "integration",
    title: "Connecting two applications",
    summary: "One contract, both sides generated and secured.",
    steps: [
      { title: "Start", body: "`/sdlc:integrate <provider> <consumer> [rest|grpc|events|webhook]` — the decision gate asks only what has no ADR yet." },
      { title: "Contract first", body: "The contract goes into `contracts/<api>/` (OpenAPI 3.1, Protobuf + Buf, AsyncAPI 3, or Standard Webhooks) and is linted and challenged by a round table before any code is generated." },
      { title: "Secure both sides", body: "TLS, OAuth2 client credentials or mTLS, scopes per operation, schema validation on the server **and** response validation on the client, limits, idempotency keys, timeouts, retries only for idempotent calls, circuit breakers." },
      { title: "Generate and test", body: "Provider models and consumer clients are generated; the consumer is built against a mock; the provider is fuzzed with Schemathesis; `oasdiff`/`buf breaking` stop breaking changes in CI." },
    ],
  },
  {
    id: "gamp5",
    title: "GAMP 5 validation for GxP functions",
    summary: "Requirements, risk, scenarios, automated evidence and an audit-ready package.",
    steps: [
      { title: "Enable it", body: "Scaffold with `-Gxp`, or copy `templates/optional/gxp` into an existing project. Fill in `validation/system.yaml` (intended use, GAMP category, Part 11 / Annex 11)." },
      { title: "Requirements and risk", body: "`/sdlc:gxp <feature>` derives `URS-nnn` items from the spec and a risk assessment per requirement (severity × probability × detectability) that sets the test rigour." },
      { title: "Scenarios", body: "Each `validation/scenarios/TS-nnn-*.yaml` holds steps with expected results and data checks — the single source for the automated run and the manual scripts. `pnpm gxp:check` proves coverage and structure." },
      { title: "Automate", body: "Implement each scenario test-first in `apps/web/e2e/gxp/TS-nnn.gxp.spec.ts` with `gxp.step()` and `gxp.check()`; expected values come from the YAML." },
      { title: "Execute with evidence", body: "Against production images only: `pnpm --filter web e2e:gxp`. Every step gets a screenshot, actual result and UTC time; every scenario a video and trace; no retries." },
      { title: "Package and verify", body: "`pnpm gxp:package` builds the report, traceability matrix, deviations, manual scripts, IQ record, summary report draft and SHA-256 manifest; `pnpm gxp:verify` proves nothing was altered." },
      { title: "People decide", body: "The validation-lead agent reviews; QA reviews, approves and signs in your QMS. The kit never signs." },
    ],
  },
  {
    id: "models",
    title: "Model routing and local models",
    summary: "Cheap models for simple work, strong models where it matters, optionally a local model.",
    steps: [
      { title: "Automatic routing", body: "Each agent has a tier: `scout` on Haiku for search and summaries; builders and reviewers on Sonnet; architecture, security, red team, moderator and validation on Opus. Ad-hoc subagents get the cheapest tier that fits (skill `model-routing`)." },
      { title: "Escalation", body: "Two failed gates, low confidence, a security/identity/GxP/contract surprise or a growing diff move the task one tier up with the full context. Gates are never run on a lower tier." },
      { title: "Local model for light tasks", body: "With Ollama installed and a model pulled, start a separate local session. Start Ollama with a 32K context window. Expect slower and weaker answers on long prompts: use it for docs, templates, test data and small test-guarded edits.", code: "# Windows PowerShell: $env:OLLAMA_CONTEXT_LENGTH=32768; ollama serve\nOLLAMA_CONTEXT_LENGTH=32768 ollama serve\nnode scripts/claude-local.mjs --model qwen3:8b" },
      { title: "Hybrid (advanced)", body: "An LLM gateway (LiteLLM proxy) can route the Haiku tier to the local model and everything else to Anthropic in one session — only with an ADR, keys stay in the gateway." },
    ],
  },
  {
    id: "release",
    title: "Releasing to Kubernetes",
    summary: "Build once, promote by digest, production only with your approval.",
    steps: [
      { title: "Test the chart locally", body: "`/sdlc:k8s-local` installs the Helm chart on kind with Traefik and cert-manager (self-signed) and runs smoke and Playwright tests." },
      { title: "Release", body: "`/sdlc:release` — release-please PR, signed image with SBOM, GitOps PR to staging, ZAP + black-box pentest, GxP package when applicable." },
      { title: "Approve", body: "Production is a separate GitOps PR with the same digest, created only after your explicit approval. Rollback is a git revert." },
    ],
  },
  {
    id: "control-room",
    title: "Run unattended and decide from your phone",
    summary: "Claude Code works on your own machine between your decisions; every decision is a pull request or issue in GitHub, so you decide in the GitHub app.",
    steps: [
      { title: "Give the runner its own account", body: "Create a free GitHub account for the runner, invite it to the repository with Write access and give it a fine-grained token for this repository only. A host never lets the author approve their own pull request, so this is what lets you approve the runner's work. With Gmail you need no new mailbox: use an address like `you+sdlcbot@gmail.com`." },
      { title: "Link the bot to gh on this machine", body: "Keep a private browser window logged in as the bot. Run the command, answer **No** to *Authenticate Git with your GitHub credentials?* (otherwise your own pushes start using the bot), press Enter at the code, enter the code at github.com/login/device in the bot's window, then switch back to your own account.", code: "gh auth login --hostname github.com --git-protocol https --web\ngh auth switch --user <your-login>" },
      { title: "Say who decides — on main", body: "Commit `.sdlc/roles.json` on the default branch: owner, approvers, QA and the bot login. The runner reads it from GitHub, never from its own disk. Production: only the owner. GxP: owner or QA. Everything else: owner or an approver.", code: "{ \"owner\": \"your-login\", \"approvers\": [\"colleague\"], \"qa\": [], \"bot\": \"your-bot\" }" },
      { title: "Check the setup", body: "Shows who the runner is, the roles file and whether GitHub enforces reviews on main (branch protection needs a paid plan for private repositories; decide per project).", code: "/sdlc:control-room doctor" },
      { title: "Install the runner on your machine", body: "Every 15 minutes inside working hours one headless tick checks your decisions, continues to the next gate and updates the status issue. Task Scheduler on Windows, systemd or cron on Linux, launchd on macOS. It prints what it creates.", code: "node <kit>/plugins/sdlc/skills/control-room/scripts/runner.mjs install --project ." },
      { title: "Decide", body: "You get a push notification with a link. The pull request says what you decide, what is in it, what Claude checked and what Approve or Request changes will cause, and shows where the feature is in the flow. Review it like any pull request; a decision question is answered with a comment `/choose <option>`. The runner confirms every decision it records on the pull request itself." },
    ],
  },
  {
    id: "extend",
    title: "Extending the kit",
    summary: "New languages, frameworks, identity providers or systems.",
    steps: [
      { title: "New guardrail", body: "`/sdlc:add-guardrail <name>` researches current docs and OWASP guidance, writes the guardrail in the fixed format with automatic checks, runs a round table and evals, and registers it in the catalog and `deps-map.json`." },
      { title: "Automatic detection", body: "The dependency-watch hook notices new dependencies without a guardrail and suggests the command." },
      { title: "Regenerate this manual", body: "After any change to skills, agents, commands or the catalog.", code: "node scripts/build-manual.mjs" },
      { title: "Prove it still works", body: "Runs the hook tests, scaffolds a fresh project and runs every check on it.", code: "node scripts/smoketest.mjs" },
    ],
  },
];

export const finder = [
  { goal: "Start a new project", command: "node scripts/new-project.mjs", why: "Scaffolds the template with guardrails, hooks, CI and free ports." },
  { goal: "Install or re-pin gstack", command: "node scripts/install-gstack.mjs", why: "Pinned commit, telemetry and update checks off, no global hooks." },
  { goal: "See context, tools and agents while working", command: "/claude-hud:setup", why: "One-time setup of the Claude HUD status line." },
  { goal: "Start or reconfigure a project (new or existing)", command: "/sdlc:setup", why: "Setup wizard: work tracking, databases, knowledge, platform choices and routing." },
  { goal: "Re-check tooling and guardrails", command: "/sdlc:init", why: "Technical checks: tools, plugins, guardrails, CLAUDE.md, graphify." },
  { goal: "Build a feature or fix a bug", command: "/sdlc:feature", why: "Takes the work through every phase with gates." },
  { goal: "Get a clickable demo before coding", command: "/sdlc:prototype", why: "Design brief + Claude Design artifact + comment hand-off." },
  { goal: "Connect two applications", command: "/sdlc:integrate", why: "Contract first; both sides generated and secured." },
  { goal: "Have something reviewed from all sides", command: "/sdlc:roundtable", why: "Independent parallel reviews and a moderator synthesis." },
  { goal: "Attack my change before release", command: "/sdlc:redteam", why: "Red vs blue; findings become failing tests." },
  { goal: "Know whether everything is really green", command: "/sdlc:verify", why: "Runs every test, scan and check for real." },
  { goal: "Validate a GxP function (GAMP 5)", command: "/sdlc:gxp", why: "URS, risk, scenarios and automated evidence." },
  { goal: "Produce the audit package", command: "/sdlc:validation-package", why: "Evidence run + package + SHA-256 verification." },
  { goal: "Test the Kubernetes deployment locally", command: "/sdlc:k8s-local", why: "kind + Traefik + cert-manager + smoke and e2e tests." },
  { goal: "Release to staging and production", command: "/sdlc:release", why: "Signed images, GitOps promotion, approval gate." },
  { goal: "Support a new language or system", command: "/sdlc:add-guardrail", why: "Researched, challenged and tested guardrail." },
  { goal: "Learn from production (alerts, incidents, feedback, evals)", command: "/sdlc:signals", why: "Signals become new intents; incidents get a postmortem." },
  { goal: "Run the flow unattended and approve gates from my phone", command: "/sdlc:control-room setup", why: "Gates become GitHub pull requests you review on your phone; a runner on your own machine continues after each decision. Production always waits for you." },
  { goal: "Save tokens on light tasks (local model)", command: "node scripts/claude-local.mjs", why: "Claude Code against a local Ollama model; gates still run on the normal tiers." },
  { goal: "Clean up project memory", command: "/sdlc:memory-audit", why: "Index, conflicts, stale references, expiring risks." },
];

export const troubleshooting = [
  { q: "Where is the audit trail of a feature?", a: "In the artefact chain: `docs/intent/INT-nnn` → `docs/specs` → `docs/plans` → commits with `Refs: INT-nnn` → `docs/reviews/<feature>.md` → `docs/signals/SIG-nnn`. GxP projects add the validation package to the review record." },
  { q: "The TDD guard blocks my edit", a: "Write or change the test for the acceptance criterion first and run it red; then the implementation edit is allowed. For a pure refactor with green tests, tell Claude so; switching the guard off needs `.sdlc/tdd-guard-off` plus an ADR." },
  { q: "git-guard refuses my commit", a: "You are on `main`. Create a branch or worktree: `git switch -c feat/<feature>-<unit>`." },
  { q: "Ports 5432 or 8080 are already in use", a: "The scaffolder picks free ports and writes them to `.env` (`DB_PORT`, `WEB_PORT`, …). Change them there; Playwright uses `E2E_BASE_URL`." },
  { q: "`pnpm run audit` fails on an advisory without a patch", a: "Mitigate, scope and time-box it: an entry in `.sdlc/accepted-advisories.json` plus an accepted-risk ADR that you approve. The audit fails again on expiry or as soon as a patch exists." },
  { q: "uv or pnpm are not found after installing", a: "Open a new terminal so PATH is refreshed. winget installs uv under `%LOCALAPPDATA%\\Microsoft\\WinGet`." },
  { q: "pre-commit hooks fail with \"uv: command not found\" on Windows", a: "The kit's hooks call tools directly (no `bash -c`), because `bash` on Windows may be WSL. Re-run the scaffolder's template or copy `.pre-commit-config.yaml` from the kit." },
  { q: "Does the kit work on Linux and macOS?", a: "Yes. All kit scripts are Node (`node scripts/<name>.mjs`) and start tools with argument arrays, never a shell string; hooks are Node too; the project template runs CI on Ubuntu. The smoketest is run on Windows and in a Linux container. On Linux, add your user to the `docker` group so the scaffolder and smoketest can reach Docker without sudo." },
  { q: "`docker compose` or Playwright cannot reach the app from WSL or a dev container", a: "Published ports listen on the Docker host. Run the smoketest with `--host <address>` (for example `host.docker.internal`) when the checks run in a different network namespace than the Docker host." },
  { q: "A GxP scenario failed — can I re-run it?", a: "Not to obtain a pass: retries are disabled and the failure is a deviation in the package. Fix the cause (script, system or environment), then execute a new run and keep both records." },
];

export const faq = [
  { q: "Does Claude sign or approve anything?", a: "No. Claude prepares, executes and packages. Approvals, risk acceptances, merges to production and GxP signatures are always yours or QA's." },
  { q: "Which language are the artefacts in?", a: "English — the kit, the generated projects, docs, ADRs, validation material and commit messages — whatever language you chat in." },
  { q: "Can I run it headless?", a: "There is a proposal for a Control Room artifact fed by headless Claude Code runs: `docs/proposals/headless-control-room.md`. It is not built yet." },
  { q: "Which external plugins does it use?", a: "Superpowers (v7.0.1), ui-ux-pro-max (v2.15.0), frontend-design, Expo skills, Claude HUD (v0.13.0), the Playwright MCP and a pinned gstack install — all free and open source; see `THIRD_PARTY.md`." },
  { q: "What is gstack used for, and what not?", a: "Only for idea and plan challenge (`/office-hours`, `/plan-ceo-review`), design (`/design-consultation`, `/design-shotgun`, `/plan-design-review`, `/design-review`) and an extra security voice (`/cso`). Its ship/review/QA skills and its browser rule are not used: Superpowers and the kit's own flow cover those." },
  { q: "Why is there no Firecrawl?", a: "By choice. Research during brainstorming uses Claude's built-in web search and fetch." },
];

export const externalTools = [
  { name: "Superpowers", pin: "v7.0.1", role: "Backbone: brainstorming, plans, TDD, subagents, worktrees, review, verification", phases: "all" },
  { name: "gstack (selected skills)", pin: "commit 00100f1", role: "/office-hours, /plan-ceo-review, /design-consultation, /plan-design-review, /design-shotgun, /cso, /design-review", phases: "1, 3, 3a, 6, 7" },
  { name: "UI/UX Pro Max", pin: "v2.15.0", role: "Design-system data: styles, palettes, font pairings", phases: "3" },
  { name: "frontend-design", pin: "official", role: "Distinctive aesthetics while building UI", phases: "3, 5" },
  { name: "web-design-guidelines (Vercel)", pin: "vendored @ 063bee9", role: "UI review gate: accessibility, UX, performance", phases: "7" },
  { name: "Expo skills + react-native-skills", pin: "unpinned / vendored", role: "Expo Router, EAS, React Native practices", phases: "5" },
  { name: "Claude HUD", pin: "v0.13.0", role: "Session monitoring in the status line: context, tools, agents, todos", phases: "every session" },
  { name: "Ollama (optional)", pin: "≥ 0.14", role: "Local model for light tasks via its Anthropic-compatible API", phases: "any, light tasks" },
  { name: "Playwright MCP", pin: "exact npm version", role: "Claude drives the real app; screenshots per viewport", phases: "5, 7" },
  { name: "archify, graphify", pin: "vendored", role: "Diagrams with validation; code knowledge graph", phases: "3, all" },
];
