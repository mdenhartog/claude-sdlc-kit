// Tests for the sdlc plugin hooks. Run: node --test plugins/sdlc/hooks/tests/
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts");

function run(script, event) {
  const res = spawnSync("node", [path.join(SCRIPTS, script)], { input: JSON.stringify(event), encoding: "utf8" });
  return { code: res.status, stdout: res.stdout, stderr: res.stderr };
}

function kitRepo(project = { activeGuardrails: ["guardrail-python", "guardrail-fastapi"] }) {
  const dir = mkdtempSync(path.join(tmpdir(), "sdlc-hooks-"));
  const g = (...args) => execFileSync("git", args, { cwd: dir, stdio: "ignore" });
  g("init", "-q", "-b", "main");
  mkdirSync(path.join(dir, ".sdlc"));
  mkdirSync(path.join(dir, "app"));
  mkdirSync(path.join(dir, "tests"));
  writeFileSync(path.join(dir, ".sdlc", "project.json"), JSON.stringify(project));
  writeFileSync(path.join(dir, "README.md"), "x");
  g("add", "-A");
  g("-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "init");
  return { dir, g };
}

test("tdd-guard blocks production edit without a changed test", () => {
  const { dir } = kitRepo();
  const r = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(dir, "app", "service.py") } });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /TDD-guard/);
});

test("tdd-guard allows production edit once a new test file exists", () => {
  const { dir } = kitRepo();
  writeFileSync(path.join(dir, "tests", "test_service.py"), "def test_x():\n    assert False\n");
  const r = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(dir, "app", "service.py") } });
  assert.equal(r.code, 0);
});

test("tdd-guard allows editing tests, docs and config", () => {
  const { dir } = kitRepo();
  for (const f of ["tests/test_a.py", "docs/specs/a.md", "vite.config.ts", "app/__init__.py"]) {
    const r = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(dir, f) } });
    assert.equal(r.code, 0, f);
  }
});

test("tdd-guard is silent outside kit projects and when disabled", () => {
  const outside = mkdtempSync(path.join(tmpdir(), "plain-"));
  assert.equal(run("tdd-guard.mjs", { cwd: outside, tool_input: { file_path: path.join(outside, "a.py") } }).code, 0);
  const { dir } = kitRepo();
  writeFileSync(path.join(dir, ".sdlc", "tdd-guard-off"), "");
  assert.equal(run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(dir, "app", "s.py") } }).code, 0);
});

test("git-guard blocks commits on main and allows them on a feature branch", () => {
  const { dir, g } = kitRepo();
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git commit -m x" } }).code, 2);
  g("switch", "-qc", "feat/x");
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git commit -m x" } }).code, 0);
});

test("git-guard blocks pushes to main and plain force pushes", () => {
  const { dir, g } = kitRepo();
  g("switch", "-qc", "feat/x");
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git push origin feat/x:main" } }).code, 2);
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git push origin main" } }).code, 2);
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git push --force origin feat/x" } }).code, 2);
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git push --force-with-lease origin feat/x" } }).code, 0);
  assert.equal(run("git-guard.mjs", { cwd: dir, tool_input: { command: "git push -u origin feat/x" } }).code, 0);
});

test("dependency-watch reports dependencies without an active guardrail", () => {
  const { dir } = kitRepo();
  const file = path.join(dir, "pyproject.toml");
  writeFileSync(file, '[project]\ndependencies = [\n  "fastapi>=0.115",\n  "stripe>=10",\n  "redis[hiredis]>=5",\n]\n');
  const r = run("dependency-watch.mjs", { cwd: dir, tool_input: { file_path: file } });
  assert.equal(r.code, 0);
  const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx, /stripe/);
  assert.match(ctx, /redis/);
  assert.doesNotMatch(ctx, /fastapi/);
});

test("dependency-watch is quiet when everything is covered or ignored", () => {
  const { dir } = kitRepo({ activeGuardrails: ["guardrail-react"], ignoredDependencies: ["left-pad"] });
  const file = path.join(dir, "package.json");
  writeFileSync(file, JSON.stringify({ dependencies: { react: "x", "left-pad": "x", clsx: "x" }, devDependencies: { "@types/react": "x", prettier: "x" } }));
  const r = run("dependency-watch.mjs", { cwd: dir, tool_input: { file_path: file } });
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "");
});

test("stop-check blocks once when a fast check fails and never loops", () => {
  const { dir } = kitRepo({ activeGuardrails: [], fastChecks: ["node -e \"process.exit(1)\""] });
  writeFileSync(path.join(dir, "app", "s.py"), "x = 1\n");
  const first = run("stop-check.mjs", { cwd: dir, stop_hook_active: false });
  assert.equal(JSON.parse(first.stdout).decision, "block");
  const again = run("stop-check.mjs", { cwd: dir, stop_hook_active: true });
  assert.equal(again.stdout, "");
});

test("stop-check passes when fast checks succeed", () => {
  const { dir } = kitRepo({ activeGuardrails: [], fastChecks: ["node -e \"process.exit(0)\""] });
  writeFileSync(path.join(dir, "app", "s.py"), "x = 1\n");
  assert.equal(run("stop-check.mjs", { cwd: dir, stop_hook_active: false }).stdout, "");
});

test("status-refresh writes docs/STATUS.md after a git worktree command and stays silent otherwise", () => {
  const { dir } = kitRepo();
  mkdirSync(path.join(dir, "scripts"));
  mkdirSync(path.join(dir, "docs", "plans"), { recursive: true });
  const kit = path.join(SCRIPTS, "..", "..", "..", "..");
  writeFileSync(path.join(dir, "scripts", "status.mjs"), readFileSync(path.join(kit, "templates", "project", "scripts", "status.mjs")));
  writeFileSync(path.join(dir, "docs", "plans", "a.md"), "---\nintent: INT-001\nfeature: a\n---\n### U-a-01: One\n- Depends on: —\n");
  const ignored = run("status-refresh.mjs", { cwd: dir, tool_name: "Bash", tool_input: { command: "ls -la" } });
  assert.equal(ignored.code, 0);
  assert.equal(existsSync(path.join(dir, "docs", "STATUS.md")), false, "an unrelated command does not refresh the page");
  const r = run("status-refresh.mjs", { cwd: dir, tool_name: "Bash", tool_input: { command: "git worktree add .worktrees/x" } });
  assert.equal(r.code, 0);
  assert.match(readFileSync(path.join(dir, "docs", "STATUS.md"), "utf8"), /U-a-01/);
  rmSync(path.join(dir, "docs", "STATUS.md"));
  assert.equal(run("status-refresh.mjs", { cwd: dir }).code, 0, "the Stop event refreshes too");
  assert.equal(existsSync(path.join(dir, "docs", "STATUS.md")), true);
  const outside = mkdtempSync(path.join(tmpdir(), "plain-"));
  assert.equal(run("status-refresh.mjs", { cwd: outside }).code, 0);
});
