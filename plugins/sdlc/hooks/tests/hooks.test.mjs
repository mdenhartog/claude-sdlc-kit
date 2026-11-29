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

test("tdd-guard judges the worktree of the edited file, not the session directory", () => {
  const { dir, g } = kitRepo();
  const wt = path.join(dir, ".worktrees", "unit");
  g("worktree", "add", "-q", "-b", "feat/u", wt);
  mkdirSync(path.join(wt, "tests"), { recursive: true });
  writeFileSync(path.join(wt, "tests", "test_service.py"), "def test_x():\n    assert False\n");
  // session cwd is the primary checkout (clean); the file lives in the worktree that has a new test
  const ok = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(wt, "app", "service.py") } });
  assert.equal(ok.code, 0);
  // a worktree without a test is still blocked, even when the primary checkout has one
  writeFileSync(path.join(dir, "tests", "test_other.py"), "def test_y():\n    assert False\n");
  const wt2 = path.join(dir, ".worktrees", "unit2");
  g("worktree", "add", "-q", "-b", "feat/u2", wt2);
  rmSync(path.join(wt2, "tests", "test_other.py"), { force: true });
  const blocked = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(wt2, "app", "service.py") } });
  assert.equal(blocked.code, 2);
});

test("tdd-guard counts a test committed earlier on the branch (red commit before green)", () => {
  const { dir, g } = kitRepo();
  g("switch", "-qc", "feat/x");
  writeFileSync(path.join(dir, "tests", "test_service.py"), "def test_x():\n    assert False\n");
  g("add", "-A");
  g("-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "test: red");
  const r = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(dir, "app", "service.py") } });
  assert.equal(r.code, 0);
});

test("tdd-guard does not count tests that are already on the default branch", () => {
  const { dir, g } = kitRepo();
  writeFileSync(path.join(dir, "tests", "test_old.py"), "def test_x():\n    assert True\n");
  g("add", "-A");
  g("-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "test: old");
  g("switch", "-qc", "feat/y");
  const r = run("tdd-guard.mjs", { cwd: dir, tool_input: { file_path: path.join(dir, "app", "service.py") } });
  assert.equal(r.code, 2);
});

test("tdd-guard judges a unit branch against its feature branch, not main", () => {
  const { dir, g } = kitRepo();
  const commit = (msg) => { g("add", "-A"); g("-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", msg); };
  g("switch", "-qc", "feat/INT-001/orders");
  writeFileSync(path.join(dir, "tests", "test_landed.py"), "def test_x():\n    assert True\n");
  commit("test: an earlier unit that already landed");
  g("switch", "-qc", "unit/INT-001/orders/02");
  const file = { cwd: dir, tool_input: { file_path: path.join(dir, "app", "service.py") } };
  assert.equal(run("tdd-guard.mjs", file).code, 2, "the landed unit's test does not count for this unit");
  writeFileSync(path.join(dir, "tests", "test_new.py"), "def test_y():\n    assert False\n");
  commit("test: red for this unit");
  assert.equal(run("tdd-guard.mjs", file).code, 0, "this unit's own red commit counts");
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

// Git Bash spells C:\x as /c/x; the guard must read both.
const bashPath = (p) => (process.platform === "win32" ? p.replace(/^([A-Za-z]):[\\/]/, (_, d) => `/${d.toLowerCase()}/`).replace(/\\/g, "/") : p);

test("git-guard judges the repository the command runs in (cd … && or git -C), not the session's folder", () => {
  const session = kitRepo(); // on the trunk
  const other = kitRepo();
  other.g("switch", "-qc", "feat/y");
  const guard = (cwd, command) => run("git-guard.mjs", { cwd, tool_input: { command } }).code;
  for (const p of [other.dir, bashPath(other.dir)]) {
    assert.equal(guard(session.dir, `cd "${p}" && git add -A && git commit -m x`), 0, `cd into a feature branch: ${p}`);
    assert.equal(guard(session.dir, `git -C "${p}" commit -m x`), 0, `git -C on a feature branch: ${p}`);
    assert.equal(guard(session.dir, `cd ${p} && git push --force-with-lease=feat/y:abc origin feat/y`), 0, "push of a feature branch");
  }
  session.g("switch", "-qc", "feat/x");
  other.g("switch", "-q", "main");
  assert.equal(guard(session.dir, `cd "${other.dir}" && git commit -m x`), 2, "cd into a repository on the trunk");
  assert.equal(guard(session.dir, `git -C ${bashPath(other.dir)} commit -m x`), 2, "git -C into a repository on the trunk");
  assert.equal(guard(session.dir, `cd "${other.dir}"; git status; cd "${session.dir}" && git commit -m x`), 0, "the last cd counts");
  const plain = mkdtempSync(path.join(tmpdir(), "plain-"));
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: plain });
  assert.equal(guard(session.dir, `cd "${plain}" && git commit -m x`), 0, "not a kit project");
});

test("git-guard reads only the git command itself, not text elsewhere in the command", () => {
  const { dir, g } = kitRepo();
  g("switch", "-qc", "feat/x");
  const guard = (command) => run("git-guard.mjs", { cwd: dir, tool_input: { command } }).code;
  assert.equal(guard("node edit.mjs <<'EOF'\n// on main\nEOF\ngit push -u origin feat/x"), 0, "a word main in a heredoc is not a push target");
  assert.equal(guard("echo done && git push origin main"), 2);
  g("switch", "-q", "main");
  assert.equal(guard(`bash -c "git commit -m x"`), 2, "a git command inside another command still counts");
  assert.equal(guard("(git commit -m x)"), 2, "and inside a subshell");
});

test("git-guard follows a cd inside a subshell", () => {
  const session = kitRepo();
  const other = kitRepo();
  other.g("switch", "-qc", "feat/y");
  assert.equal(run("git-guard.mjs", { cwd: session.dir, tool_input: { command: `(cd "${other.dir}" && git commit -m x)` } }).code, 0);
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

test("dependency-watch accepts any of several guardrails that cover a dependency", () => {
  const { dir } = kitRepo({ activeGuardrails: ["guardrail-node-javascript"] });
  const file = path.join(dir, "package.json");
  writeFileSync(file, JSON.stringify({ devDependencies: { eslint: "x", "eslint-plugin-n": "x", "eslint-plugin-security": "x", "@eslint/js": "x", globals: "x" } }));
  const r = run("dependency-watch.mjs", { cwd: dir, tool_input: { file_path: file } });
  assert.equal(r.code, 0);
  assert.equal(r.stdout, "");
});

test("dependency-watch still reports a shared dependency when none of its guardrails is active", () => {
  const { dir } = kitRepo({ activeGuardrails: ["guardrail-python"] });
  const file = path.join(dir, "package.json");
  writeFileSync(file, JSON.stringify({ devDependencies: { eslint: "x" } }));
  const ctx = JSON.parse(run("dependency-watch.mjs", { cwd: dir, tool_input: { file_path: file } }).stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx, /eslint/);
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
  mkdirSync(path.join(dir, "scripts", "lib"));
  writeFileSync(path.join(dir, "scripts", "lib", "branches.mjs"), readFileSync(path.join(kit, "templates", "project", "scripts", "lib", "branches.mjs")));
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

function integrationRepo(project = { activeGuardrails: [] }, state = null, stub = "// stub\n") {
  const { dir, g } = kitRepo(project);
  mkdirSync(path.join(dir, "scripts"));
  writeFileSync(path.join(dir, "scripts", "integrate.mjs"), stub);
  if (state) {
    mkdirSync(path.join(dir, ".sdlc", "run"), { recursive: true });
    writeFileSync(path.join(dir, ".sdlc", "run", "integrate.json"), JSON.stringify(state));
  }
  return { dir, g, head: execFileSync("git", ["rev-parse", "main"], { cwd: dir, encoding: "utf8" }).trim() };
}

test("stop-check reports a failed integration run once", () => {
  const { dir, head } = integrationRepo({ activeGuardrails: [], fastChecks: ["node -e \"process.exit(0)\""] }, null);
  mkdirSync(path.join(dir, ".sdlc", "run"), { recursive: true });
  const failed = { requested: { sha: head }, last: { ref: "abc1234def", ok: false, reported: false, failures: [{ name: "pytest with coverage (backend)", tail: "boom in test_orders" }] } };
  writeFileSync(path.join(dir, ".sdlc", "run", "integrate.json"), JSON.stringify(failed));
  const first = run("stop-check.mjs", { cwd: dir, stop_hook_active: false });
  const reason = JSON.parse(first.stdout).reason;
  assert.match(reason, /integration run on abc1234 failed/);
  assert.match(reason, /boom in test_orders/);
  assert.equal(JSON.parse(readFileSync(path.join(dir, ".sdlc", "run", "integrate.json"), "utf8")).last.reported, true);
  assert.equal(run("stop-check.mjs", { cwd: dir, stop_hook_active: false }).stdout, "", "reported once, then quiet");
});

test("stop-check asks for an integration run when main has moved, and not when it is covered", () => {
  const stub = 'import { writeFileSync } from "node:fs";\nwriteFileSync("requested.txt", process.argv.slice(2).join(" "));\n';
  const { dir, head } = integrationRepo({ activeGuardrails: [], fastChecks: ["node -e \"process.exit(0)\""] }, null, stub);
  run("stop-check.mjs", { cwd: dir, stop_hook_active: false });
  assert.equal(readFileSync(path.join(dir, "requested.txt"), "utf8"), "request --ref main");
  rmSync(path.join(dir, "requested.txt"));
  mkdirSync(path.join(dir, ".sdlc", "run"), { recursive: true });
  writeFileSync(path.join(dir, ".sdlc", "run", "integrate.json"), JSON.stringify({ requested: { sha: head }, last: null }));
  run("stop-check.mjs", { cwd: dir, stop_hook_active: false });
  assert.equal(existsSync(path.join(dir, "requested.txt")), false, "the newest main commit is already requested");
});

test("stop-check leaves integration alone when the project switches it off", () => {
  const stub = 'import { writeFileSync } from "node:fs";\nwriteFileSync("requested.txt", "x");\n';
  const { dir } = integrationRepo({ activeGuardrails: [], integration: false }, null, stub);
  run("stop-check.mjs", { cwd: dir, stop_hook_active: false });
  assert.equal(existsSync(path.join(dir, "requested.txt")), false);
});
