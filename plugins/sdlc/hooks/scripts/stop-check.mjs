// Stop check: before Claude ends a turn with uncommitted code changes, run the project's
// fast checks (`.sdlc/project.json` "fastChecks", default: pre-commit on changed files).
// Failing checks block the stop once so Claude fixes or reports them; never loops.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { git, isDisabled, isKitProject, readEvent, repoRoot } from "./lib.mjs";

const event = readEvent();
if (event.stop_hook_active) process.exit(0);

const root = repoRoot(event.cwd || process.cwd());
if (!isKitProject(root) || isDisabled(root, "stop-check")) process.exit(0);

const changed = (git(["status", "--porcelain", "--untracked-files=all"], root) || "")
  .split("\n")
  .map((line) => line.slice(3).trim())
  .filter((p) => /\.(py|ts|tsx|js|jsx|mjs|ya?ml|toml|json|Dockerfile)$|Dockerfile$/.test(p));
if (changed.length === 0) process.exit(0);

const project = JSON.parse(readFileSync(path.join(root, ".sdlc", "project.json"), "utf8"));
const checks = project.fastChecks?.length ? project.fastChecks : [`pre-commit run --files ${changed.map((p) => JSON.stringify(p)).join(" ")}`];

const failures = [];
for (const cmd of checks) {
  try {
    execSync(cmd, { cwd: root, stdio: ["ignore", "pipe", "pipe"], timeout: 240_000 });
  } catch (err) {
    const out = `${err.stdout || ""}${err.stderr || ""}`.trim();
    if (/not found|not recognized|ENOENT/.test(out)) continue; // tool missing: /sdlc:init reports it
    failures.push(`$ ${cmd}\n${out.slice(-2000)}`);
  }
}
if (failures.length === 0) process.exit(0);

process.stdout.write(JSON.stringify({
  decision: "block",
  reason: `stop-check (sdlc-kit): snelle checks falen op de ongecommitte wijzigingen. Los ze op of meld ze expliciet aan de gebruiker voordat je stopt.\n\n${failures.join("\n\n")}`,
}));
process.exit(0);
