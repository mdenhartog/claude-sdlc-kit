// Reference of every script of the kit and of generated projects, with every option. Hand-written, but a test
// (scripts/tests/manual.test.mjs) fails when a script gains an option that is not listed here, so it cannot go stale.
// Option format: [flag, value or default, what it does]. `file` is read by the test; `none` means no options.

export const createProject = {
  intro: "`node scripts/new-project.mjs` creates a complete project from the kit's template: files, guardrails, dependencies at their latest compatible versions (uv, pnpm), local secrets, free ports, the first commit and the pre-commit hooks. Run it from the claude-sdlc-kit folder, then open the new folder in Claude Code and run `/sdlc:setup`.",
  recipes: [
    { title: "A web app (the default)", code: "node scripts/new-project.mjs --name \"Notes\"", note: "FastAPI backend, React web app, PostgreSQL, Docker, Helm chart; no native app, no agents." },
    { title: "With a mobile app", code: "node scripts/new-project.mjs --name \"Notes\" --mobile expo", note: "`expo` creates apps/mobile with Expo Router; `capacitor` wraps apps/web instead." },
    { title: "A validated (GxP) system", code: "node scripts/new-project.mjs --name \"Batch Records\" --gxp --git-host bitbucket", note: "Adds the GAMP 5 track (validation/, evidence tests, package scripts). Bitbucket gets Pipelines instead of GitHub Actions." },
    { title: "Optional backend building blocks", code: "node scripts/new-project.mjs --name \"Planner\" --path ~/projects/planner --optional redis,apscheduler,langfuse", note: "Each name adds its dependency and activates its guardrail." },
    { title: "An agent system on Docker and Kubernetes", code: "node scripts/new-project.mjs --name \"Assistant\" --agents", note: "A starter MCP server (tools), an agent (assistant) and the Helm chart for components, with the agent guardrails and ADR-0005." },
    { title: "An agent system on AWS AgentCore with chat channels", code: "node scripts/new-project.mjs --name \"Assistant\" --agents --platform aws --channels telegram,whatsapp", note: "Adds the CDK app (deploy/aws), AgentCore Memory, the AWS guardrails and a gateway for Telegram and WhatsApp." },
    { title: "Create the files, install nothing", code: "node scripts/new-project.mjs --name \"Notes\" --skip-install", note: "For a dry look or an offline machine; run `uv sync` and `pnpm install` later." },
  ],
  options: [
    ["--name <text>", "required", "Project name. The folder, package and image names are derived from it (lowercase, hyphens)."],
    ["--path <dir>", "<projects folder>/<slug>", "Where to create the project. The folder must not exist or be empty."],
    ["--mobile expo|capacitor|none", "none", "Native app: Expo / React Native (apps/mobile), Capacitor around apps/web, or none (responsive web only). Activates the mobile guardrails and Maestro."],
    ["--optional <list>", "none", "Comma-separated backend building blocks: celery, redis, langfuse, pydantic-ai, fastmcp, apscheduler, llm. Each adds its dependency and guardrail."],
    ["--gxp", "off", "Adds the GAMP 5 validation track: validation/ (URS, risk, scenarios), Playwright evidence tests, `pnpm gxp:*` scripts, ADR-0004, guardrail-gxp-data-integrity."],
    ["--git-host github|bitbucket", "github", "CI and pull request conventions: GitHub Actions and release-please, or Bitbucket Pipelines with commit-and-tag-version."],
    ["--owner <login>", "from `gh`, else OWNER", "Account or organisation for image names (ghcr.io/<owner>/...) and the suggested remote."],
    ["--agents", "off", "Adds the agent platform: MCP server `tools`, agent `assistant`, the Helm chart for components, the agent guardrails and ADR-0005. Implied by --platform other than self and by --channels."],
    ["--platform self|aws|hybrid", "self", "Where agents run: self (Docker Desktop, Kubernetes), aws (Bedrock AgentCore Runtime and Memory; adds deploy/aws and the AWS guardrails) or hybrid (both). Recorded in ADR-0005."],
    ["--channels <list>", "none", "Comma-separated chat channels: telegram, whatsapp. Adds the gateway `chat-gateway` and the channel guardrails; each channel needs an allow-list before it starts."],
    ["--skip-install", "off", "Copy and fill the template but do not run uv, pnpm, Expo or Capacitor installs."],
    ["-h, --help", "", "Show the usage line and exit."],
  ],
  after: "The script prints the next steps: open the folder in Claude Code, trust the plugins from `.claude/settings.json`, run `/sdlc:setup`, then `/sdlc:intent` and `/sdlc:feature`. Add more building blocks later with `/sdlc:component`.",
};

export const scripts = [
  {
    id: "new-project", title: "new-project.mjs", file: "scripts/new-project.mjs", where: "kit",
    summary: "Creates a project from the template. Every option is described under *Create a project*.",
    usage: "node scripts/new-project.mjs --name <name> [--path <dir>] [--mobile expo|capacitor|none] [--optional <list>] [--owner <login>] [--gxp] [--git-host github|bitbucket] [--agents] [--platform self|aws|hybrid] [--channels telegram,whatsapp] [--skip-install]",
    options: createProject.options,
  },
  {
    id: "add-component", title: "add-component.mjs", file: "scripts/add-component.mjs", where: "kit",
    summary: "Adds an agent, MCP server, channel gateway, the AWS CDK app or the Helm chart to an existing project (what `/sdlc:component` runs). Dependencies are resolved to their latest compatible versions; the component is registered in `.sdlc/components.json` and its compose file is included in `compose.yaml`.",
    usage: "node scripts/add-component.mjs --kind mcp-server|agent|channel|aws|chart [--name <kebab-name>] [--project <dir>] [--protocol http|a2a] [--skip-install]",
    options: [
      ["--kind <kind>", "required", "mcp-server, agent, channel (Telegram + WhatsApp gateway), aws (CDK app in deploy/aws) or chart (Helm chart in deploy/charts/component)."],
      ["--name <kebab-name>", "required except for aws and chart", "Lowercase letters, digits and hyphens, 3–32 characters; it becomes the folder, image and compose service name."],
      ["--project <dir>", "current folder", "The project (must contain .sdlc/project.json)."],
      ["--protocol http|a2a", "http", "Agents only: `a2a` makes the agent callable by other agents (Agent2Agent, port 9000)."],
      ["--skip-install", "off", "Create the files without running uv (also the case when uv is missing)."],
      ["-h, --help", "", "Show the usage line."],
    ],
    examples: ["node scripts/add-component.mjs --project . --kind agent --name planner --protocol a2a"],
  },
  {
    id: "components", title: "scripts/components.mjs (in a project)", file: "templates/project/scripts/components.mjs", where: "project",
    summary: "Runs the same checks over every component in `.sdlc/components.json` (and `deploy/aws`). CI calls it too. Also available as `pnpm components` and `pnpm components:upgrade`.",
    usage: "node scripts/components.mjs list | check [name] | audit [name] | upgrade [name]",
    options: [
      ["list", "", "Show the registered components and their kind and path."],
      ["check [name]", "all components", "uv sync, ruff, format check, pyright, bandit and pytest with the coverage gate (the CDK app: ruff and pytest)."],
      ["audit [name]", "all components", "`pip-audit` on the locked dependencies: known vulnerabilities."],
      ["upgrade [name]", "all components", "`uv lock --upgrade`, `uv sync`, then `check`: moves to the latest compatible versions and shows what broke."],
    ],
    noFlags: true,
  },
  {
    id: "docs", title: "scripts/docs.mjs (in a project)", file: "templates/project/scripts/docs.mjs", where: "project",
    summary: "Documentation tooling: generates the API reference from the code and checks that the documentation set is complete and current. CI calls `check`; a pre-commit hook calls `api` when backend code changes. Also available as `pnpm docs:api` and `pnpm docs:check`.",
    usage: "node scripts/docs.mjs api | reference | check",
    options: [
      ["api", "", "Exports the OpenAPI document from the backend (`docs/api/openapi.json`) and renders `docs/api/reference.md`: authentication schemes, access and a curl example per operation."],
      ["reference", "", "Renders `docs/api/reference.md` from the existing `openapi.json` only (no backend needed)."],
      ["check", "", "Fails when the README is missing or has placeholders, the reference is stale, a finished spec has no `docs:` page (or reason), or a relative link or image in the docs is broken."],
    ],
    noFlags: true,
  },
  {
    id: "upgrade-project", title: "upgrade-project.mjs", file: "scripts/upgrade-project.mjs", where: "kit",
    summary: "Brings a project made with an older kit up to this kit version (what `/sdlc:upgrade` runs). A dry run by default. Adds new tooling scripts, replaces tooling files the project never changed, merges `.gitignore`, `package.json` scripts, `.claude/settings.json` and `CLAUDE.md`, installs the Git hooks and tells how to update the plugin hooks. A file you changed is kept and the kit version is put in `.sdlc/upgrade/<version>/`. Which files are kept current is listed in `templates/upgrade-manifest.json`.",
    usage: "node scripts/upgrade-project.mjs [--project <dir>] [--apply] [--allow-dirty] [--no-branch] [--no-hooks] [--update-plugin]",
    options: [
      ["--project <dir>", "current folder", "The project to upgrade (must contain .sdlc/project.json)."],
      ["--apply", "off", "Write the changes, on a new branch chore/kit-<version>; without it nothing is written."],
      ["--allow-dirty", "off", "Apply even when the project has uncommitted changes (otherwise refused)."],
      ["--no-branch", "off", "Do not create the branch chore/kit-<version>."],
      ["--no-hooks", "off", "Do not run `pre-commit install`; the command is printed instead."],
      ["--update-plugin", "off", "Also run `claude plugin marketplace update` and `claude plugin update sdlc@claude-sdlc-kit` (changes your user-level plugin install)."],
      ["-h, --help", "", "Show the usage line."],
    ],
  },
  {
    id: "status", title: "scripts/status.mjs (in a project)", file: "templates/project/scripts/status.mjs", where: "project",
    summary: "Build status: what is being built right now, split intent, feature and unit, with the TDD stage and the worktree of each unit. Derived from `docs/intent`, `docs/plans`, git worktrees and branches, the commits on each branch, `Unit:` trailers on `main` and pull requests; never typed by hand. Writes `docs/STATUS.md` in the main worktree (gitignored). The plugin hook `status-refresh` runs it after Git commands and when Claude stops; `/sdlc:status` shows it; the Control Room adds the tables to its status issue. Also available as `pnpm status`.",
    usage: "node scripts/status.mjs [--stdout] [--escape] [--no-prs] [--quiet] [--root <dir>]",
    options: [
      ["--stdout", "off", "Print the page instead of writing `docs/STATUS.md`."],
      ["--escape", "off", "Escape plan text for a Git host issue (no markup, links or @mentions)."],
      ["--no-prs", "off", "Do not ask the Git host (`gh`) for pull requests; the hook uses this to stay fast and offline."],
      ["--quiet", "off", "Print nothing (the hook)."],
      ["--root <dir>", "current folder", "Project root. From a feature worktree the page is still written in the main worktree."],
    ],
  },
  {
    id: "check-tools", title: "check-tools.mjs", file: "scripts/check-tools.mjs", where: "kit",
    summary: "Checks the tools the kit needs (Git, Node, Docker, uv, pnpm, pre-commit, GitHub CLI, Claude Code) and shows how to fix what is missing.",
    usage: "node scripts/check-tools.mjs [--install]",
    options: [["--install", "off", "Also install what can be installed safely: pnpm, uv and pre-commit everywhere; Git and gh through winget (Windows) or Homebrew (macOS). On Linux system packages are only printed. Docker Desktop and the Claude app are never installed for you."]],
    noFlags: true,
  },
  {
    id: "install-gstack", title: "install-gstack.mjs", file: "scripts/install-gstack.mjs", where: "kit",
    summary: "Installs gstack (selected skills for design and plan challenge) pinned to a reviewed commit, with telemetry, update checks and global hooks off. Needs Git, bash (Git Bash on Windows) and Bun.",
    usage: "node scripts/install-gstack.mjs [--commit <sha>] [--target <dir>] [--force]",
    options: [
      ["--commit <sha>", "the pinned reviewed commit", "Another commit; review its diff first, this is the only way to upgrade."],
      ["--target <dir>", "~/.claude/skills/gstack", "Install location."],
      ["--force", "off", "Reinstall over an existing installation."],
    ],
  },
  {
    id: "claude-local", title: "claude-local.mjs", file: "scripts/claude-local.mjs", where: "kit",
    summary: "Starts Claude Code against a local Ollama model for light tasks (skill model-routing). The settings apply to this process only.",
    usage: "node scripts/claude-local.mjs [--model <name>] [--endpoint <url>] [-- <claude arguments>]",
    options: [
      ["--model <name>", "qwen3:8b", "The local model; use a coding model of 30B+ parameters on a GPU for real work."],
      ["--endpoint <url>", "http://localhost:11434", "Ollama's address."],
      ["-- <arguments>", "", "Everything after `--` goes to Claude Code, for example `-p \"Summarise the last 10 commits\"`."],
    ],
  },
  {
    id: "check-stack", title: "check-stack.mjs", file: "scripts/check-stack.mjs", where: "kit",
    summary: "Compares the libraries behind the templates and guardrails (`plugins/sdlc/guardrails/stack.json`) with their latest releases and licences. Exit 10 when a minor or major release, a licence outside the allowed list or a failed lookup needs a look (skill stack-upgrade, `/sdlc:update-stack`).",
    usage: "node scripts/check-stack.mjs [--write] [--markdown] [--add <package> [--npm] --guardrail <name>]",
    options: [
      ["--write", "off", "Record the latest versions as checked. Only after the upgrade is verified."],
      ["--markdown", "off", "Print the report as Markdown only (for an issue or pull request)."],
      ["--add <package>", "", "Start tracking a library (PyPI by default); needs --guardrail."],
      ["--npm", "off", "With --add: the package is on npm."],
      ["--guardrail <name>", "", "With --add: the guardrail that covers the library."],
    ],
  },
  {
    id: "components-smoketest", title: "components-smoketest.mjs", file: "scripts/components-smoketest.mjs", where: "kit",
    summary: "Proves the agent platform templates still pass every check with the newest libraries: creates a throwaway project, adds every component kind and runs ruff, pyright, bandit, pytest, pip-audit and helm lint. Needs uv.",
    usage: "node scripts/components-smoketest.mjs [--keep] [--path <dir>]",
    options: [
      ["--keep", "off", "Keep the throwaway project afterwards."],
      ["--path <dir>", "a temporary folder", "Where to create it."],
    ],
  },
  {
    id: "smoketest", title: "smoketest.mjs", file: "scripts/smoketest.mjs", where: "kit",
    summary: "End-to-end test of the kit: the kit's own tests, a freshly scaffolded project with every check, the prod-like Docker stack with Playwright, the GAMP 5 evidence run and Helm lint. Prints a table and exits non-zero when anything fails.",
    usage: "node scripts/smoketest.mjs [--path <dir>] [--mobile expo|capacitor|none] [--no-gxp] [--keep] [--host <address>]",
    options: [
      ["--path <dir>", "<projects folder>/sdlc-smoketest", "Where to scaffold the test project."],
      ["--mobile expo|capacitor|none", "expo", "Which mobile target to test."],
      ["--no-gxp", "off", "Skip the GAMP 5 validation track."],
      ["--keep", "off", "Keep the project and its containers afterwards."],
      ["--host <address>", "127.0.0.1", "Where the published ports are reachable (for Docker on another machine)."],
    ],
  },
  {
    id: "linux-smoketest", title: "linux-smoketest.mjs", file: "scripts/linux-smoketest.mjs", where: "kit",
    summary: "Runs the full smoketest in a Debian container, from any machine with Docker. Use it after changing scripts.",
    usage: "node scripts/linux-smoketest.mjs [--image <name>] [--volume <name>] [-- <smoketest options>]",
    options: [
      ["--image <name>", "claude-sdlc-kit/linux-bench:local", "Name of the test-bench image."],
      ["--volume <name>", "sdlc-kit-linux", "Docker volume used as work folder."],
      ["-- <options>", "", "Options after `--` go to smoketest.mjs, for example `-- --mobile none`."],
    ],
  },
  {
    id: "build-manual", title: "build-manual.mjs", file: "scripts/build-manual.mjs", where: "kit",
    summary: "Regenerates `docs/manual/index.html` from the skills, agents, guardrail catalog, flow tables and the hand-written files in `docs/manual/`. Run it after every change to the kit.",
    usage: "node scripts/build-manual.mjs", options: [], none: true,
  },
  {
    id: "build-flow-diagram", title: "build-flow-diagram.mjs", file: "scripts/build-flow-diagram.mjs", where: "kit",
    summary: "Regenerates `docs/sdlc-flow.svg`, the flow diagram of the README, with fixed geometry.",
    usage: "node scripts/build-flow-diagram.mjs", options: [], none: true,
  },
  {
    id: "control-room-e2e", title: "control-room-e2e.mjs", file: "scripts/control-room-e2e.mjs", where: "kit",
    summary: "End-to-end test of the Control Room on real GitHub (kit development only): creates a private throwaway repository, runs the CLI as the bot, decides as the owner and deletes the repository again.",
    usage: "node scripts/control-room-e2e.mjs --bot <login> [--keep] [--report <file.json>]",
    options: [
      ["--bot <login>", "required", "The runner's GitHub account (a second `gh` login, or BOT_GH_TOKEN)."],
      ["--keep", "off", "Keep the repository for inspection."],
      ["--report <file.json>", "", "Write the evidence report here."],
    ],
  },
  {
    id: "runner", title: "Control Room runner and CLI", file: "plugins/sdlc/skills/control-room/scripts/runner.mjs", where: "project",
    summary: "The runner starts one headless tick on a schedule (Task Scheduler, systemd user timer or cron, launchd); `control-room.mjs` is the CLI the flow uses for gates, questions and the status issue. See *Run unattended and decide from your phone*.",
    usage: "node <skill folder>/scripts/runner.mjs install|uninstall|status|tick --project <path> [--every 15] [--dry-run]\nnode <skill folder>/scripts/control-room.mjs feature|event|gate|question|status|doctor|init ...",
    options: [
      ["--project <path>", "required", "The project the schedule belongs to."],
      ["--every <minutes>", "15", "Tick interval for `install` (the tick itself respects the working hours in `.sdlc/control-room.json`)."],
      ["--dry-run", "off", "Show what `install` or `uninstall` would do."],
    ],
  },
  {
    id: "audit", title: "scripts/audit.mjs (in a project)", file: "templates/project/scripts/audit.mjs", where: "project",
    summary: "Dependency audit with time-boxed, path-restricted risk acceptance (`.sdlc/accepted-advisories.json`). `pnpm run audit`; CI runs it.",
    usage: "node scripts/audit.mjs [--level high|critical|moderate]",
    options: [["--level <level>", "high", "The lowest severity that fails the audit."]],
    noFlags: true,
  },
  {
    id: "mobile-bundle", title: "scripts/check-mobile-bundle.mjs (in a project)", file: "templates/project/scripts/check-mobile-bundle.mjs", where: "project",
    summary: "Proves that build-time-only packages never reach the shipped Expo app: exports the bundle and fails when a forbidden package name appears. `pnpm run check:mobile-bundle`.",
    usage: "node scripts/check-mobile-bundle.mjs [package ...]",
    options: [["package ...", "node-forge", "Package names that must not appear in the bundle."]],
    noFlags: true,
  },
  {
    id: "gxp-scripts", title: "pnpm gxp:* (projects made with --gxp)", file: "templates/optional/gxp/scripts/gxp/build-package.mjs", where: "project",
    summary: "The GAMP 5 track: validate the scenario files, run the evidence tests, build the audit package and verify it.",
    usage: "pnpm gxp:check | pnpm --filter web e2e:gxp | pnpm gxp:package [run-id] | pnpm gxp:verify [run-id]",
    options: [
      ["pnpm gxp:check", "", "Validate `validation/` (URS, risk, scenarios, traceability)."],
      ["pnpm --filter web e2e:gxp", "", "Run the scenarios against production images; screenshots, video and trace per step."],
      ["pnpm gxp:package [run-id]", "latest run", "Build the validation package with the SHA-256 manifest."],
      ["pnpm gxp:verify [run-id]", "latest run", "Check the package against its manifest."],
    ],
    noFlags: true,
  },
];

// The skills you start yourself with /sdlc:<name> (the Commands section of the manual). A test checks that every skill with
// an argument-hint or disable-model-invocation is listed. release, aws and setup are user-only; the others Claude may also run.
export const commandSkills = [
  "add-guardrail",
  "aws",
  "bugs",
  "component",
  "control-room",
  "documentation",
  "feature",
  "gxp",
  "init",
  "integrate",
  "intent",
  "k8s-local",
  "memory-audit",
  "prototype",
  "redteam",
  "release",
  "roundtable",
  "setup",
  "signals",
  "status",
  "tutorial",
  "update-stack",
  "upgrade",
  "validation-package",
  "verify"
];
