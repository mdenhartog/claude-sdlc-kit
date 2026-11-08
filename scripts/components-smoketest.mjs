#!/usr/bin/env node
// Proves that the agent platform templates still work with the LATEST libraries: creates a throwaway project,
// adds every component kind (dependencies resolved to the newest compatible versions), then runs the same checks
// as CI (ruff, format, pyright, bandit, pytest with the coverage gate, the CDK synth test, helm lint).
// Run after /sdlc:update-stack, after changing a template, or on a schedule. Windows, Linux and macOS; needs uv.
//
//   node scripts/components-smoketest.mjs [--keep] [--path <dir>]
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { green, hasTool, red, run, step } from "./lib/kit.mjs";

const { values: opts } = parseArgs({ options: { keep: { type: "boolean", default: false }, path: { type: "string" } } });
const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (!hasTool("uv")) throw new Error("uv is required (https://docs.astral.sh/uv/)");

const project = resolve(opts.path ?? mkdtempSync(join(tmpdir(), "sdlc-components-")));
mkdirSync(join(project, ".sdlc"), { recursive: true });
mkdirSync(join(project, "scripts"), { recursive: true });
writeFileSync(join(project, ".sdlc", "project.json"), "{}\n");
writeFileSync(join(project, "package.json"), `${JSON.stringify({ name: "components-smoketest" })}\n`);
writeFileSync(join(project, "compose.yaml"), "name: components-smoketest\n\nservices: {}\n");
cpSync(join(kitRoot, "templates", "project", "scripts", "components.mjs"), join(project, "scripts", "components.mjs"));

const add = (...args) => run("node", [join(kitRoot, "scripts", "add-component.mjs"), "--project", project, ...args], { capture: true });
const results = [];
const check = (name, fn) => {
  step(name);
  try { fn(); results.push([name, true]); } catch (error) { results.push([name, false]); console.log(red(String(error.message ?? error).split("\n").slice(-30).join("\n"))); }
};

check("add an MCP server", () => add("--kind", "mcp-server", "--name", "tools"));
check("add an agent (HTTP)", () => add("--kind", "agent", "--name", "assistant"));
check("add an agent (A2A)", () => add("--kind", "agent", "--name", "peer", "--protocol", "a2a"));
check("add a channel gateway", () => add("--kind", "channel", "--name", "chat-gateway"));
check("add the Helm chart", () => add("--kind", "chart"));
check("add the AWS CDK app", () => add("--kind", "aws"));
check("every component passes ruff, format, pyright, bandit and pytest", () => run("node", ["scripts/components.mjs", "check"], { cwd: project, capture: true }));
check("every component is free of known vulnerabilities (pip-audit)", () => run("node", ["scripts/components.mjs", "audit"], { cwd: project, capture: true }));
if (hasTool("helm")) {
  check("the Helm chart lints and renders", () => {
    const chart = join(project, "deploy", "charts", "component");
    run("helm", ["lint", "--strict", chart], { capture: true });
    run("helm", ["template", "demo", chart, "--set", "ingress.enabled=true", "--set", "ingress.host=bot.example.com"], { capture: true });
  });
}

for (const [name, ok] of results) console.log((ok ? green : red)(`[${ok ? "PASS" : "FAIL"}] ${name}`));
if (!opts.keep) rmSync(project, { recursive: true, force: true });
else console.log(`Kept: ${project}`);
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
