#!/usr/bin/env node
// Adds a building block to a project made from the kit (Windows, Linux, macOS):
//
//   node scripts/add-component.mjs --project <dir> --kind mcp-server --name notes-tools
//   node scripts/add-component.mjs --project <dir> --kind agent      --name assistant
//   node scripts/add-component.mjs --project <dir> --kind channel    --name chat-gateway   # Telegram + WhatsApp webhooks
//   node scripts/add-component.mjs --project <dir> --kind aws                              # CDK app for AgentCore + Bedrock
//   node scripts/add-component.mjs --project <dir> --kind chart                            # generic Helm chart for components
//
// Each Python component is a self-contained uv project (own pyproject, lockfile, Dockerfile, tests) in
// mcp-servers/, agents/ or channels/, registered in .sdlc/components.json. Dependencies are added without
// a version, so uv resolves the LATEST compatible releases; update later with `node scripts/components.mjs upgrade`.
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { green, hasTool, run, step, yellow } from "./lib/kit.mjs";
import { INFRA, KINDS, declareDependencies, registerInArchitecture, includeInCompose, nextPort, placeholdersFor, readRegistry, renderTemplate, validateName, writeRegistry } from "./lib/components.mjs";

const usage = `Usage: node scripts/add-component.mjs --kind mcp-server|agent|channel|aws|chart [--name <kebab-name>]
       [--project <dir>] [--protocol http|a2a] [--skip-install]`;

const { values: opts } = parseArgs({
  options: {
    kind: { type: "string" },
    name: { type: "string" },
    project: { type: "string", default: process.cwd() },
    protocol: { type: "string", default: "http" },
    "skip-install": { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});
if (opts.help || !opts.kind) {
  console.log(usage);
  process.exit(opts.help ? 0 : 2);
}

const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const project = resolve(opts.project);
if (!existsSync(join(project, ".sdlc", "project.json"))) throw new Error(`'${project}' is not a project made with the kit (no .sdlc/project.json)`);
const projectSlug = JSON.parse(readFileSync(join(project, "package.json"), "utf8")).name?.replace(/^@/, "").replace(/\/.*$/, "") ?? "app";
/** Owner for image names in the chart: the git remote (github.com/<owner>/<repo>), else the one the app chart already uses, else OWNER. */
const remote = run("git", ["remote", "get-url", "origin"], { cwd: project, capture: true, allowFail: true }).stdout.trim();
const appValues = join(project, "deploy", "charts", "app", "values.yaml");
const chartOwner = existsSync(appValues) ? /ghcr\.io\/([\w-]+)\//.exec(readFileSync(appValues, "utf8"))?.[1] : undefined;
const owner = /[:/]([^/:]+)\/[^/]+?(?:\.git)?$/.exec(remote)?.[1] ?? (chartOwner && chartOwner !== "OWNER" ? chartOwner : "OWNER");
const skipInstall = opts["skip-install"] || !hasTool("uv");
if (!opts["skip-install"] && !hasTool("uv")) console.log(yellow("uv not found: dependencies are not installed (see installHint in scripts/lib/kit.mjs)."));

/** Adds dependencies at their latest compatible versions and writes uv.lock. */
function addPython(dir, { packages, dev }) {
  if (skipInstall) {
    declareDependencies(dir, { packages, dev });
    console.log(yellow(`    dependencies declared, not locked: run 'uv lock' in ${dir} (or 'node scripts/components.mjs upgrade') before building images`));
    return;
  }
  if (packages.length > 0) run("uv", ["add", ...packages], { cwd: dir });
  if (dev.length > 0) run("uv", ["add", "--dev", ...dev], { cwd: dir });
}

function addInfra(kind) {
  const spec = INFRA[kind];
  const target = join(project, spec.target);
  step(`Adding ${kind} to ${spec.target}`);
  renderTemplate({ kitRoot, template: spec.template, target, placeholders: placeholdersFor({ name: kind, projectSlug, port: 0, owner }) });
  if (spec.packages.length > 0 || spec.dev.length > 0) addPython(target, spec);
  console.log(green(`Done: ${spec.target}`));
}

if (opts.kind in INFRA) {
  addInfra(opts.kind);
  process.exit(0);
}

const spec = KINDS[opts.kind];
if (!spec) throw new Error(`--kind must be one of: ${[...Object.keys(KINDS), ...Object.keys(INFRA)].join(", ")}`);
const name = validateName(opts.name);
const protocol = oneOf(opts.protocol.toLowerCase(), opts.kind === "agent" ? ["http", "a2a"] : ["http"]);
function oneOf(value, allowed) {
  if (!allowed.includes(value)) throw new Error(`--protocol must be one of: ${allowed.join(", ")} for ${opts.kind}`);
  return value;
}

const registry = readRegistry(project);
if (registry.components.some((c) => c.name === name)) throw new Error(`A component named '${name}' already exists (.sdlc/components.json)`);
const port = nextPort(registry, opts.kind);
const relPath = join(spec.root, name);
const target = join(project, relPath);

step(`Creating ${opts.kind} '${name}' in ${relPath}`);
const containerPort = opts.kind === "agent" && protocol === "a2a" ? 9000 : spec.containerPort;
renderTemplate({ kitRoot, template: spec.template, target, placeholders: placeholdersFor({ name, projectSlug, port, containerPort, protocol, owner }) });
registry.components.push({
  name, kind: opts.kind, path: relPath.replaceAll("\\", "/"), protocol: opts.kind === "agent" ? protocol.toUpperCase() : spec.protocol,
  port, containerPort, memory: opts.kind === "agent", auth: "iam",
});
writeRegistry(project, registry);
registerInArchitecture(project, { id: name, kind: opts.kind, path: relPath.replaceAll("\\", "/") });
if (includeInCompose(project, join(relPath, "compose.yaml"))) console.log(`    compose.yaml now includes ${relPath}/compose.yaml`);
// MCP servers and agents need a bearer token for local runs: the example file documents it, .env (git-ignored) gets a fresh random one.
const tokenKeys = { "mcp-server": "MCP_AUTH_TOKEN", agent: "AGENT_AUTH_TOKEN" };
if (tokenKeys[opts.kind]) {
  const key = `${tokenKeys[opts.kind]}_${name.replaceAll("-", "_").toUpperCase()}`;
  const append = (file, line) => existsSync(file) && appendFileSync(file, `
# ${name}: bearer token (32+ characters); the component refuses to start without it
${line}
`, "utf8");
  append(join(project, ".env.example"), `${key}=`);
  append(join(project, ".env"), `${key}=${randomBytes(24).toString("hex")}`);
}

step("Dependencies (latest compatible versions via uv)");
addPython(target, spec);

console.log("");
console.log(green(`Done: ${relPath}`));
console.log(`  test:  node scripts/components.mjs test ${name}`);
console.log(`  run:   docker compose --profile components up ${name}`);
console.log("  next:  describe what it should do with /sdlc:feature, then change app/tools.py (or app/agent.py) test-first");
