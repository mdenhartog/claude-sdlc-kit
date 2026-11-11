#!/usr/bin/env node
// Scaffolds a new project from the claude-sdlc-kit template (Windows, Linux, macOS).
//
// Copies templates/project, fills in the placeholders, selects the active guardrails, adds the
// dependencies at their latest compatible versions (uv / pnpm), generates local secrets and free
// ports, makes the initial commit on main and installs the pre-commit hooks. Run again on a folder that
// is already a kit project, it scaffolds nothing and only repairs what was left open (owner, hooks).
//
//   node scripts/new-project.mjs --name "Notes" --mobile expo
//   node scripts/new-project.mjs --name "Planner" --path ~/projects/planner --optional redis,apscheduler
//   node scripts/new-project.mjs --name "Batch Records" --gxp          # adds the GAMP 5 validation track
//   node scripts/new-project.mjs --name "Assistant" --agents --platform aws --channels telegram,whatsapp
//   options: --mobile expo|capacitor|none  --git-host github|bitbucket  --owner <login>  --kit-repo <owner/repo>  --skip-install  --skip-plugins
//            --agents (starter agent + MCP server)  --platform self|aws|hybrid  --channels telegram,whatsapp
import { randomBytes } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { recordKitFiles } from "./lib/upgrade.mjs";
import {
  dockerRunning, freePort, githubLogin, green, hasTool, installHint, isTemplateText, kitRepoOf, PRE_COMMIT_PYTHON,
  preCommitInstallArgs, preCommitInstallHint, projectsRoot, run, step, today, workingPreCommit, yellow,
} from "./lib/kit.mjs";
import { installProjectPlugins } from "./lib/plugins.mjs";

const usage = `Usage: node scripts/new-project.mjs --name <name> [--path <dir>] [--mobile expo|capacitor|none]
       [--optional celery,redis,langfuse,pydantic-ai,fastmcp,apscheduler,llm] [--owner <login>]
       [--kit-repo <owner/repo>]
       [--gxp] [--git-host github|bitbucket] [--skip-install] [--skip-plugins]
       [--agents] [--platform self|aws|hybrid] [--channels telegram,whatsapp]`;

const { values: opts } = parseArgs({
  options: {
    name: { type: "string" },
    path: { type: "string" },
    mobile: { type: "string", default: "none" },
    optional: { type: "string", default: "" },
    owner: { type: "string" },
    "kit-repo": { type: "string" },
    gxp: { type: "boolean", default: false },
    agents: { type: "boolean", default: false },
    platform: { type: "string", default: "self" },
    channels: { type: "string", default: "" },
    "git-host": { type: "string", default: "github" },
    "skip-install": { type: "boolean", default: false },
    "skip-plugins": { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});
if (opts.help || !opts.name) {
  console.log(usage);
  process.exit(opts.help ? 0 : 2);
}

function oneOf(label, value, allowed) {
  if (!allowed.includes(value)) throw new Error(`--${label} must be one of: ${allowed.join(", ")} (got '${value}')`);
  return value;
}

const name = opts.name;
const mobile = oneOf("mobile", opts.mobile, ["expo", "capacitor", "none"]);
const gitHost = oneOf("git-host", opts["git-host"], ["github", "bitbucket"]);
const optional = opts.optional.split(",").map((s) => s.trim()).filter(Boolean);
for (const opt of optional) oneOf("optional", opt, ["celery", "redis", "langfuse", "pydantic-ai", "fastmcp", "apscheduler", "llm"]);
const gxp = opts.gxp;
const platform = oneOf("platform", opts.platform, ["self", "aws", "hybrid"]);
const channels = opts.channels.split(",").map((s) => s.trim()).filter(Boolean);
for (const channel of channels) oneOf("channels", channel, ["telegram", "whatsapp"]);
const agents = opts.agents || channels.length > 0 || platform !== "self";
const skipInstall = opts["skip-install"];

const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const template = join(kitRoot, "templates", "project");
const kitVersion = JSON.parse(readFileSync(join(kitRoot, "plugins", "sdlc", ".claude-plugin", "plugin.json"), "utf8")).version;

// --- names and paths -------------------------------------------------------------------------
const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
if (!slug) throw new Error(`Name '${name}' yields an empty slug`);
const target = resolve(opts.path ?? join(projectsRoot(), slug));
// The plugin marketplace is the GitHub repository this kit was cloned from; the owner is whoever will own
// the project's repository (images go to ghcr.io/<owner>/...). They are different things.
const kitRepo = opts["kit-repo"] ?? kitRepoOf(kitRoot);
if (!/^[\w.-]+\/[\w.-]+$/.test(kitRepo)) throw new Error(`--kit-repo must be <owner>/<repo> (got '${kitRepo}')`);
let owner = opts.owner || githubLogin() || (await askOwner()) || "OWNER";
if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(owner)) throw new Error(`--owner must be a GitHub account or organisation name (got '${owner}')`);

/** Asks for the owner on an interactive terminal; empty when there is none (Claude, CI) or the user skips. */
async function askOwner() {
  if (!process.stdin.isTTY) return "";
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("GitHub account or organisation that will own this project's repository (Enter = decide later): ");
  rl.close();
  return answer.trim();
}

function warnOwner(current) {
  if (current !== "OWNER") return;
  console.log(yellow("No owner known (no --owner, 'gh' not logged in): image names still say ghcr.io/OWNER/... in deploy/."));
  console.log(yellow("  Fix it later with the same command plus --owner <account-or-organisation>; it repairs the existing project."));
  console.log(yellow("  Use the owner of the project's repository: the release workflow pushes images to ghcr.io/<repository owner>/<repository>/."));
}

/** Installs the Git hooks, repairing pre-commit first (pinned Python) when it does not start. */
function installHooks(project) {
  let preCommit = workingPreCommit();
  if (!preCommit && hasTool("uv")) {
    step(`Installing pre-commit with Python ${PRE_COMMIT_PYTHON}`);
    run("uv", preCommitInstallArgs, { allowFail: true });
    preCommit = workingPreCommit();
  }
  const hookCommand = "pre-commit install --hook-type pre-commit --hook-type commit-msg";
  if (!preCommit) {
    console.log(yellow(`pre-commit does not start. Install it with: ${preCommitInstallHint}, then run in the project: ${hookCommand}`));
    console.log(yellow("  'Access denied' on pre-commit.exe means antivirus or company policy blocks it: ask IT to allow ~/.local/bin/pre-commit.exe."));
    return;
  }
  step("Installing pre-commit hooks");
  const installed = run(preCommit, ["install", "--hook-type", "pre-commit", "--hook-type", "commit-msg"], { cwd: project, allowFail: true });
  if (installed.status !== 0) console.log(yellow(`The pre-commit hooks could not be installed. The project is complete; later run: ${hookCommand}`));
}

/** Installs the plugins the project enables, unless --skip-plugins; reports per plugin. */
function installPlugins(project) {
  if (opts["skip-plugins"]) return;
  step("Installing the Claude Code plugins of the project (local scope)");
  const { ok, lines } = installProjectPlugins(project);
  for (const line of lines) console.log(`  ${line}`);
  console.log((ok ? green : yellow)("  Plugins load when a session starts: reload the VS Code window (Developer: Reload Window) or start a new Claude Code session."));
}

/** Replaces text in every text file below dir; returns the changed paths relative to root. */
function replaceIn(root, dir, from, to) {
  const changed = [];
  if (!existsSync(join(root, dir))) return changed;
  for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(ya?ml|json|md|tpl)$/.test(entry.name)) continue;
    const file = join(entry.parentPath ?? entry.path, entry.name);
    const text = readFileSync(file, "utf8");
    if (!text.includes(from)) continue;
    writeFileSync(file, text.replaceAll(from, to));
    changed.push(relative(root, file).split("\\").join("/"));
  }
  return changed;
}

// --- an existing target: repair a project made earlier instead of failing ---------------------
if (existsSync(target) && readdirSync(target).length > 0) {
  if (!existsSync(join(target, ".sdlc", "project.json"))) {
    throw new Error(`Target '${target}' exists, is not empty and is not a project made with this kit. Choose another --path.`);
  }
  step(`${target} is already a kit project: nothing is scaffolded again, only what was left open is repaired`);
  const changed = [
    ...replaceIn(target, ".claude", '"OWNER/claude-sdlc-kit"', JSON.stringify(kitRepo)),
    ...(owner === "OWNER" ? [] : replaceIn(target, "deploy", "ghcr.io/OWNER/", `ghcr.io/${owner}/`)),
  ];
  for (const file of changed) console.log(green(`  fixed ${file}`));
  if (changed.length > 0) console.log(yellow("  Review and commit these changes on a branch."));
  if (!existsSync(join(target, ".git", "hooks", "pre-commit"))) installHooks(target);
  installPlugins(target);
  if (!dockerRunning()) console.log(yellow("Docker is not running: start Docker Desktop (wait for 'running') before 'pnpm dev' or the local cluster."));
  warnOwner(owner);
  console.log(green(`Ready: ${target}. Open it in Claude Code and continue with /sdlc:setup.`));
  process.exit(0);
}

// --- tools -----------------------------------------------------------------------------------
const missing = ["git", "node", "uv", "pnpm", "docker"].filter((tool) => !hasTool(tool));
if (missing.length > 0 && !skipInstall) {
  console.log(yellow(`Missing tools: ${missing.join(", ")}`));
  for (const tool of missing) console.log(`  ${tool.padEnd(7)} ${installHint(tool)}`);
  throw new Error("Install the missing tools or use --skip-install.");
}

// --- guardrails ------------------------------------------------------------------------------
const guardrails = [
  "guardrail-python", "guardrail-fastapi", "guardrail-pydantic", "guardrail-sqlalchemy-alembic", "guardrail-pytest",
  "guardrail-typescript", "guardrail-react", "guardrail-react-router", "guardrail-tanstack-query", "guardrail-vite",
  "guardrail-tailwind", "guardrail-vitest-rtl", "guardrail-playwright", "guardrail-a11y",
  "guardrail-tls-certificates", "guardrail-docker", "guardrail-compose", "guardrail-kubernetes", "guardrail-helm",
];
const mobileTargets = {
  expo: { guardrails: ["guardrail-expo-react-native", "guardrail-maestro"], label: "Expo / React Native (apps/mobile)" },
  capacitor: { guardrails: ["guardrail-capacitor", "guardrail-maestro"], label: "Capacitor around apps/web" },
  none: { guardrails: [], label: "no native app; responsive web" },
};
const mobileGuardrails = mobileTargets[mobile].guardrails;
guardrails.push(...mobileGuardrails, ...optional.map((opt) => `guardrail-${opt}`));
if (gxp) guardrails.push("guardrail-gxp-data-integrity");
if (agents) {
  guardrails.push("guardrail-mcp-server", "guardrail-strands-agents", "guardrail-agent-memory", "guardrail-rag", "guardrail-a2a", "guardrail-llm");
  if (platform !== "self") guardrails.push("guardrail-aws-agentcore", "guardrail-bedrock", "guardrail-aws-cdk");
  guardrails.push(...channels.map((channel) => `guardrail-${channel}`));
}

let pnpmVersion = "12.15.0";
let mcpVersion = "0.0.83";
if (hasTool("npm")) {
  const latest = (pkg) => run("npm", ["view", pkg, "version"], { capture: true, allowFail: true }).stdout.trim();
  pnpmVersion = latest("pnpm") || pnpmVersion;
  mcpVersion = latest("@playwright/mcp") || mcpVersion;
}

const placeholders = {
  "{{PROJECT_NAME}}": name,
  "{{PROJECT_SLUG}}": slug,
  "{{ACTIVE_GUARDRAILS_JSON}}": JSON.stringify(guardrails).replace(/","/g, '", "'),
  "{{ACTIVE_GUARDRAILS}}": guardrails.join(", "),
  "{{MOBILE_GUARDRAILS_JSON}}": JSON.stringify(mobileGuardrails).replace(/","/g, '", "'),
  "{{MOBILE_TARGET}}": mobileTargets[mobile].label,
  "{{EXPO_ENABLED}}": String(mobile === "expo"),
  "{{PLAYWRIGHT_MCP_VERSION}}": mcpVersion,
  "{{PNPM_VERSION}}": pnpmVersion,
  "{{GITHUB_OWNER}}": owner,
  "{{KIT_REPO}}": kitRepo,
  "{{DATE}}": today(),
  "{{KIT_VERSION}}": kitVersion,
};

// --- copy + fill -----------------------------------------------------------------------------
step(`Copying the template to ${target}`);
mkdirSync(target, { recursive: true });
cpSync(template, target, { recursive: true });
if (mobile === "none") rmSync(join(target, ".claude", "rules", "mobile.md"), { force: true });
if (gitHost === "bitbucket") {
  step("Using Bitbucket: Pipelines instead of GitHub Actions");
  cpSync(join(kitRoot, "templates", "optional", "bitbucket", "bitbucket-pipelines.yml"), join(target, "bitbucket-pipelines.yml"));
  renameSync(join(target, ".github", "pull_request_template.md"), join(target, "docs", "pull-request-template.md"));
  rmSync(join(target, ".github"), { recursive: true, force: true });
  rmSync(join(target, "release-please-config.json"), { force: true });
  rmSync(join(target, ".release-please-manifest.json"), { force: true });
}
if (gxp) {
  step("Adding the GAMP 5 validation track (validation/, e2e/gxp, scripts/gxp)");
  cpSync(join(kitRoot, "templates", "optional", "gxp"), target, { recursive: true });
}

step("Filling in placeholders");
function fillPlaceholders(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== ".git" && entry.name !== "node_modules") fillPlaceholders(full);
      continue;
    }
    const buffer = readFileSync(full);
    if (!isTemplateText(entry.name, buffer)) continue;
    const text = buffer.toString("utf8");
    let filled = text;
    for (const [key, value] of Object.entries(placeholders)) filled = filled.split(key).join(value);
    if (filled !== text) writeFileSync(full, filled, "utf8");
  }
}
fillPlaceholders(target);

step("Generating local secrets and free ports (.env)");
let envText = readFileSync(join(target, ".env.example"), "utf8").replace(/^POSTGRES_PASSWORD=.*$/m, `POSTGRES_PASSWORD=${randomBytes(24).toString("hex")}`);
for (const key of ["DB_PORT", "MAIL_PORT", "API_DEV_PORT", "WEB_DEV_PORT", "WEB_PORT"]) {
  const match = envText.match(new RegExp(`^${key}=(\\d+)`, "m"));
  if (!match) continue;
  const port = await freePort(Number(match[1]));
  if (port !== Number(match[1])) console.log(`    ${key} ${match[1]} is in use; using ${port}`);
  envText = envText.replace(new RegExp(`^${key}=\\d+`, "m"), `${key}=${port}`);
}
writeFileSync(join(target, ".env"), envText, "utf8");

run("git", ["init", "-q", "-b", "main"], { cwd: target });

const dot = "·";
const backend = join(target, "backend");
const web = join(target, "apps", "web");
if (!skipInstall) {
  step("Backend dependencies (latest stable versions via uv)");
  run("uv", ["add", "fastapi", "uvicorn[standard]", "pydantic", "pydantic-settings"], { cwd: backend });
  run("uv", ["add", "--dev", "httpx", "pytest", "pytest-asyncio", "pytest-cov", "hypothesis", "respx", "ruff", "pyright", "bandit", "vulture", "xenon", "pip-audit", "deptry", "diff-cover"], { cwd: backend });
  const pyOptional = { celery: "celery", redis: "redis", langfuse: "langfuse", "pydantic-ai": "pydantic-ai-slim", fastmcp: "fastmcp", apscheduler: "apscheduler" };
  for (const opt of optional) if (pyOptional[opt]) run("uv", ["add", pyOptional[opt]], { cwd: backend });

  step("API documentation (docs/api/openapi.json and reference.md from the code)");
  run("node", [join(target, "scripts", "docs.mjs"), "api"], { cwd: target });
  step("Web dependencies (compatible versions via pnpm)");
  run("pnpm", ["add", "react", "react-dom", `@${slug}/tokens@workspace:*`], { cwd: web });
  // typescript < 7 and eslint 9: required by typescript-eslint and jsx-a11y (guardrail-typescript).
  run("pnpm", ["add", "-D", "vite", "@vitejs/plugin-react", "typescript@~6.0", "tailwindcss", "@tailwindcss/vite",
    "vitest", "@vitest/coverage-v8", "jsdom", "@testing-library/react", "@testing-library/jest-dom",
    "axe-core", "eslint@^9", "typescript-eslint", "eslint-plugin-react", "eslint-plugin-react-hooks", "eslint-plugin-jsx-a11y",
    "@tanstack/eslint-plugin-query", "@playwright/test", "@axe-core/playwright", "@types/react", "@types/react-dom", "@types/node"], { cwd: web });
  run("pnpm", ["add", "-Dw", "knip"], { cwd: target });
  run("node", ["packages/tokens/build.mjs"], { cwd: target });

  if (mobile === "expo") {
    step("Creating the Expo app (apps/mobile)");
    run("pnpm", ["create", "expo-app", "apps/mobile", "--template", "blank-typescript", "--no-install"], { cwd: target });
    run("pnpm", ["install", "--no-frozen-lockfile"], { cwd: target }); // the scaffolder creates the lockfile, also when CI is set
    // app.json of the template references these plugins; expo install picks SDK-compatible versions.
    run("pnpm", ["exec", "expo", "install", "expo-system-ui", "expo-updates"], { cwd: join(target, "apps", "mobile") });
    run("node", [join(target, "scripts", "architecture.mjs"), "add", "--root", target, "--id", "mobile", "--kind", "mobile", "--path", "apps/mobile",
      "--name", "Mobile app", "--depends-on", "api,tokens",
      "--responsibility", "Native user interface (Expo) for phone and tablet: presentation, interaction and client state; talks to the API over HTTP only."], { cwd: target });

    // Mitigated, time-boxed acceptance of the unpatched node-forge advisory in the Expo CLI (ADR-0003).
    const expoTemplates = join(kitRoot, "templates", "optional", "expo");
    const expires = today(30);
    for (const [source, dest] of [
      ["accepted-advisories.json", join(".sdlc", "accepted-advisories.json")],
      ["ADR-0003-accepted-risk-node-forge.md", join("docs", "memory", "decisions", "ADR-0003-accepted-risk-node-forge.md")],
    ]) {
      const text = readFileSync(join(expoTemplates, source), "utf8").replaceAll("{{EXPIRES}}", expires).replaceAll("{{DATE}}", today());
      mkdirSync(dirname(join(target, dest)), { recursive: true });
      writeFileSync(join(target, dest), text, "utf8");
    }
    appendFileSync(join(target, "docs", "memory", "index.md"),
      `- ADR-0003 ${dot} Accepted risk (mitigated): node-forge in Expo tooling, review ${expires} ${dot} area:security ${dot} tags:supply-chain,accepted-risk ${dot} decisions/ADR-0003-accepted-risk-node-forge.md\n`, "utf8");
  }
  if (mobile === "capacitor") {
    step("Adding Capacitor to apps/web");
    run("pnpm", ["add", "@capacitor/core", "@capacitor/android", "@capacitor/ios"], { cwd: web });
    run("pnpm", ["add", "-D", "@capacitor/cli"], { cwd: web });
    run("pnpm", ["exec", "cap", "init", name, `com.example.${slug.replaceAll("-", "")}`, "--web-dir", "dist"], { cwd: web });
  }

  // Patched versions for vulnerable transitive dependencies (adds pnpm overrides; secure-by-design supply chain).
  step("Patching vulnerable transitive dependencies (pnpm audit --fix)");
  run("pnpm", ["audit", "--fix"], { cwd: target, allowFail: true });
  run("pnpm", ["install", "--no-frozen-lockfile"], { cwd: target }); // the scaffolder creates the lockfile, also when CI is set
}

if (gxp) {
  appendFileSync(join(target, "docs", "memory", "index.md"),
    `- ADR-0004 ${dot} GxP validation approach: GAMP 5 track with automated evidence ${dot} area:gxp ${dot} tags:gamp5,validation ${dot} decisions/ADR-0004-gxp-validation.md\n`, "utf8");
  if (!skipInstall) {
    run("pnpm", ["add", "-Dw", "yaml"], { cwd: target });
    run("pnpm", ["add", "-D", "yaml"], { cwd: web });
    run("npm", ["pkg", "set", "scripts.gxp:check=node scripts/gxp/validate-scenarios.mjs", "scripts.gxp:package=node scripts/gxp/build-package.mjs", "scripts.gxp:verify=node scripts/gxp/verify-package.mjs"], { cwd: target });
    run("npm", ["pkg", "set", "scripts.e2e:gxp=playwright test -c playwright.gxp.config.ts"], { cwd: web });
  }
}

if (agents) {
  step(`Adding the agent platform (platform: ${platform}${channels.length ? `, channels: ${channels.join(", ")}` : ""})`);
  const add = (...args) => run("node", [join(kitRoot, "scripts", "add-component.mjs"), "--project", target, ...(skipInstall ? ["--skip-install"] : []), ...args]);
  add("--kind", "mcp-server", "--name", "tools");
  add("--kind", "agent", "--name", "assistant");
  if (channels.length > 0) add("--kind", "channel", "--name", "chat-gateway");
  add("--kind", "chart");
  // Wire the starter components together in .env (local, git-ignored): the agent knows the tools, the gateway knows the agent.
  const envFile = join(target, ".env");
  const secret = (key) => new RegExp(`^${key}=(.+)$`, "m").exec(readFileSync(envFile, "utf8"))?.[1];
  const wiring = [`AGENT_MCP_URLS_ASSISTANT=http://tools:8000/mcp`, `AGENT_MCP_TOKEN_ASSISTANT=${secret("MCP_AUTH_TOKEN_TOOLS") ?? ""}`];
  if (channels.length > 0) wiring.push(`AGENT_URL_CHAT_GATEWAY=http://assistant:8080`, `AGENT_TOKEN_CHAT_GATEWAY=${secret("AGENT_AUTH_TOKEN_ASSISTANT") ?? ""}`);
  if (existsSync(envFile)) appendFileSync(envFile, `\n# Starter wiring (agents/assistant -> mcp-servers/tools, channels/chat-gateway -> agents/assistant)\n${wiring.join("\n")}\n`, "utf8");
  if (platform !== "self") add("--kind", "aws");
  const where = {
    self: "They run on Docker Desktop and Kubernetes (deploy/charts/component); models through Amazon Bedrock unless build_model is changed.",
    aws: "They are hosted on Amazon Bedrock AgentCore Runtime with AgentCore Memory (deploy/aws); channel gateways run as ordinary containers.",
    hybrid: "The same containers run on Docker Desktop, Kubernetes and AgentCore Runtime (deploy/aws); choose per environment.",
  }[platform];
  const tags = `agents,mcp,a2a${platform === "self" ? "" : ",aws,agentcore,bedrock"}`;
  writeFileSync(join(target, "docs", "memory", "decisions", "ADR-0005-agent-platform.md"), [
    "---", "id: ADR-0005", `title: Agent platform ${platform}${channels.length ? ` with ${channels.join(" and ")}` : ""}`, "status: accepted",
    `date: ${today()}`, "area: agent-platform", `tags: [${tags}]`, "---", "", "## Decision", "",
    "Agents, MCP servers and channel gateways are separate containers (agents/, mcp-servers/, channels/), registered in .sdlc/components.json.",
    `Platform: **${platform}**. ${where}`, "", "## Consequences", "",
    "Libraries are resolved to their latest compatible versions when a component is created; move them later with `node scripts/components.mjs upgrade`. Changing platform is a new ADR that supersedes this one.", "",
  ].join("\n"), "utf8");
  appendFileSync(join(target, "docs", "memory", "index.md"),
    `- ADR-0005 ${dot} Agent platform: ${platform} ${dot} area:agent-platform ${dot} tags:${tags} ${dot} decisions/ADR-0005-agent-platform.md\n`, "utf8");
}

// Markdown must be correct from the first commit: this also repairs files that generators (create-expo-app, ...) write.
step("Normalising Markdown (markdownlint-cli2 --fix)");
const lint = run("npx", ["--yes", "markdownlint-cli2@0.24.0", "--fix"], { cwd: target, capture: true, allowFail: true });
if (lint.status !== 0) console.log(yellow(`Some Markdown still fails markdownlint; fix it with: npx markdownlint-cli2 --fix
${lint.output ?? ""}`));

// Remember the text the kit wrote, so a later /sdlc:upgrade can tell local changes from kit text.
recordKitFiles({ kitRoot, project: target });

step("Initial commit on main");
run("git", ["add", "-A"], { cwd: target });
run("git", ["-c", "commit.gpgsign=false", "commit", "-q", "-m", `chore: scaffold project from claude-sdlc-kit ${kitVersion}`], { cwd: target });

installHooks(target);
installPlugins(target);

console.log("");
console.log(green(`Done: ${target}`));
console.log("Next steps:");
console.log("  1. Open the folder in Claude Code and trust the plugins from .claude/settings.json");
console.log("  2. /sdlc:setup  (setup wizard: questionnaire, guardrails, project workflow)");
console.log("  3. /sdlc:feature <name>");
if (gitHost === "bitbucket") {
  console.log("  Remote: create the repository in Bitbucket, then: git remote add origin <url>; git push -u origin main");
  console.log("  Bitbucket settings: branch restrictions on main, merge checks (builds + approvals), squash merge, secured variables; paste docs/pull-request-template.md as default PR description");
} else {
  console.log(`  Remote: gh repo create ${owner}/${slug} --private --source "${target}" --push   (only if you want that)`);
}
console.log(`  Plugins come from github.com/${kitRepo} (.claude/settings.json).`);
if (!dockerRunning()) console.log(yellow("  Docker is not running: start Docker Desktop (wait for 'running') before 'pnpm dev' or the local cluster."));
warnOwner(owner);
