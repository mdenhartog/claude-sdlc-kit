// Stop check: before Claude ends a turn with uncommitted code changes, run the project's
// fast checks (`.sdlc/project.json` "fastChecks", default: pre-commit on the changed files plus the
// static checks of `node scripts/check.mjs unit --static`). It also reports a failed rolling
// integration run once (`node scripts/integrate.mjs`) and asks for a new run when `main` has moved.
// Failing checks block the stop once so Claude fixes or reports them; never loops.
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { git, isDisabled, isKitProject, readEvent, repoRoot } from "./lib.mjs";

const event = readEvent();
if (event.stop_hook_active) process.exit(0);

const root = repoRoot(event.cwd || process.cwd());
if (!isKitProject(root) || isDisabled(root, "stop-check")) process.exit(0);

const project = JSON.parse(readFileSync(path.join(root, ".sdlc", "project.json"), "utf8"));
const failures = [];

// --- rolling integration run ------------------------------------------------------------------
const integrate = path.join(root, "scripts", "integrate.mjs");
const stateFile = path.join(root, ".sdlc", "run", "integrate.json");
if (project.integration !== false && existsSync(integrate)) {
  let state = {};
  try { state = JSON.parse(readFileSync(stateFile, "utf8")); } catch { state = {}; }
  if (state.last && state.last.ok === false && !state.last.reported) {
    const lines = (state.last.failures ?? []).map((f) => `$ ${f.name}\n${String(f.tail ?? "").slice(-1200)}`);
    failures.push(`integration run on ${String(state.last.ref).slice(0, 7)} failed (the full suite on the newest landed state of main or a feature branch):\n${lines.join("\n\n")}`);
    const tmp = `${stateFile}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify({ ...state, last: { ...state.last, reported: true } }, null, 2)}\n`);
    renameSync(tmp, stateFile);
  }
  // Requests are kept per branch (scripts/integrate.mjs), so asking for main never pushes out a feature branch run.
  const main = (git(["rev-parse", "--verify", "-q", "main"], root) || "").trim();
  const known = [state.tested?.main, state.pending?.main?.sha, state.last?.ref, state.requested?.branch ? null : state.requested?.sha];
  if (main && !known.includes(main)) {
    try { execFileSync(process.execPath, [integrate, "request", "--ref", "main"], { cwd: root, stdio: "ignore", timeout: 15_000 }); } catch { /* the run is optional */ }
  }
}

// --- fast checks on the uncommitted changes ---------------------------------------------------
const changed = (git(["status", "--porcelain", "--untracked-files=all"], root) || "")
  .split("\n")
  .map((line) => line.slice(3).trim())
  .filter((p) => /\.(py|ts|tsx|js|jsx|mjs|md|ya?ml|toml|json|Dockerfile)$|Dockerfile$/.test(p));

if (changed.length > 0) {
  const defaults = [`pre-commit run --files ${changed.map((p) => JSON.stringify(p)).join(" ")}`];
  if (existsSync(path.join(root, "scripts", "check.mjs"))) defaults.push("node scripts/check.mjs unit --static");
  const checks = project.fastChecks?.length ? project.fastChecks : defaults;
  for (const cmd of checks) {
    try {
      execSync(cmd, { cwd: root, stdio: ["ignore", "pipe", "pipe"], timeout: 240_000 });
    } catch (err) {
      const out = `${err.stdout || ""}${err.stderr || ""}`.trim();
      if (/not found|not recognized|ENOENT/.test(out)) continue; // tool missing: /sdlc:init reports it
      failures.push(`$ ${cmd}\n${out.slice(-2000)}`);
    }
  }
}
if (failures.length === 0) process.exit(0);

process.stdout.write(JSON.stringify({
  decision: "block",
  reason: `stop-check (sdlc-kit): checks fail. Fix them or report them explicitly to the user before you stop.\n\n${failures.join("\n\n")}`,
}));
process.exit(0);
