// Scoped checks, the rolling integration run and path-scoped CI (templates/project/scripts/check.mjs,
// integrate.mjs, ci-changes.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const load = (name) => import(pathToFileURL(join(kit, "templates", "project", "scripts", name)).href);
const check = await load("check.mjs");
const integrate = await load("integrate.mjs");
const ci = await load("ci-changes.mjs");

const write = (dir, f, text = "") => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
const git = (dir, ...args) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: "pipe" });
const PYPROJECT = (extra = "") => `[project]\nname="x"\n[dependency-groups]\ndev=["pytest","pytest-cov","ruff","pyright","bandit"${extra}]\n[tool.ruff]\n[tool.pyright]\n`;
const PACKAGE = (extra = "") => `${JSON.stringify({ name: "p", devDependencies: { eslint: "x", typescript: "x", vitest: "x", ...extra } })}\n`;
const args = (steps) => steps.map((s) => `${s.cwd}: ${s.tool} ${s.args.join(" ")}`);

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "feedback-"));
  write(dir, "backend/pyproject.toml", PYPROJECT(',"pytest-testmon"'));
  write(dir, "backend/app/orders.py", "x = 1\n");
  write(dir, "backend/tests/test_orders.py", "def test_x():\n    pass\n");
  write(dir, "apps/web/package.json", PACKAGE());
  write(dir, "apps/web/tsconfig.json", "{}\n");
  write(dir, "apps/web/src/a.tsx", "export {};\n");
  write(dir, "packages/tokens/package.json", PACKAGE({ vitest: undefined }));
  write(dir, "packages/tokens/src/t.ts", "export {};\n");
  write(dir, "scripts/architecture.mjs", "// stub\n");
  write(dir, "docs/architecture/model.json", JSON.stringify({ components: [
    { id: "web", kind: "frontend", paths: ["apps/web"], dependsOn: ["api", "tokens"] },
    { id: "tokens", kind: "shared", paths: ["packages/tokens"], dependsOn: [] },
    { id: "api", kind: "backend", paths: ["backend"], dependsOn: [] },
  ] }));
  return dir;
}

test("unit: a backend change runs lint, types, security and only the affected tests", () => {
  const dir = fixture();
  const steps = args(check.planUnit(dir, ["backend/app/orders.py"]));
  assert.ok(steps.includes("backend: uv run ruff check app/orders.py"));
  assert.ok(steps.includes("backend: uv run ruff format --check app/orders.py"));
  assert.ok(steps.includes("backend: uv run pyright app/orders.py"));
  assert.ok(steps.includes("backend: uv run bandit -q -c pyproject.toml app/orders.py"));
  assert.ok(steps.includes("backend: uv run pytest -q --no-cov --testmon"), "affected tests only, without coverage");
  assert.ok(steps.includes(".: node scripts/architecture.mjs check"));
});

test("unit: a test file is not scanned by bandit, and without testmon all tests of the project run", () => {
  const dir = fixture();
  assert.ok(!args(check.planUnit(dir, ["backend/tests/test_orders.py"])).some((s) => s.includes("bandit")));
  write(dir, "backend/pyproject.toml", PYPROJECT());
  assert.ok(args(check.planUnit(dir, ["backend/app/orders.py"])).includes("backend: uv run pytest -q --no-cov"));
});

test("unit: dependency, schema or contract files widen the backend tests to all of them", () => {
  const dir = fixture();
  for (const file of ["backend/pyproject.toml", "backend/uv.lock", "backend/alembic/env.py", "backend/openapi.json"]) {
    if (!existsSync(join(dir, file))) write(dir, file, "x");
    const steps = args(check.planUnit(dir, [file]));
    assert.ok(steps.includes("backend: uv run pytest -q --no-cov"), `${file} runs every backend test`);
    assert.ok(!steps.some((s) => s.includes("--testmon")), file);
  }
});

test("unit: a web change runs eslint on the file, tsc and the related tests; --static leaves the tests out", () => {
  const dir = fixture();
  const steps = args(check.planUnit(dir, ["apps/web/src/a.tsx"]));
  assert.ok(steps.includes("apps/web: pnpm exec eslint --cache src/a.tsx"));
  assert.ok(steps.some((s) => s.startsWith("apps/web: pnpm exec tsc --noEmit --incremental")));
  assert.ok(steps.includes("apps/web: pnpm exec vitest related --run --passWithNoTests src/a.tsx"));
  assert.ok(!args(check.planUnit(dir, ["apps/web/src/a.tsx"], { staticOnly: true })).some((s) => s.includes("vitest")));
});

test("unit: a change in a shared package also checks the components that depend on it", () => {
  const dir = fixture();
  const steps = args(check.planUnit(dir, ["packages/tokens/src/t.ts"]));
  assert.ok(steps.includes("packages/tokens: pnpm exec eslint --cache src/t.ts"));
  assert.ok(steps.includes("apps/web: pnpm exec vitest run --passWithNoTests"), "web depends on tokens");
  assert.ok(steps.some((s) => s.startsWith("apps/web: pnpm exec tsc")));
  assert.ok(!args(check.planUnit(dir, ["apps/web/src/a.tsx"])).some((s) => s.startsWith("packages/tokens")), "the other direction does not widen");
});

test("unit: a contract change reaches the consumers, an ordinary backend change does not", () => {
  const dir = fixture();
  write(dir, "backend/openapi.json", "{}");
  assert.ok(args(check.planUnit(dir, ["backend/openapi.json"])).includes("apps/web: pnpm exec vitest run --passWithNoTests"));
  assert.ok(!args(check.planUnit(dir, ["backend/app/orders.py"])).some((s) => s.startsWith("apps/web")));
});

test("unit: documents and unknown files need no checks", () => {
  const dir = fixture();
  assert.deepEqual(check.planUnit(dir, ["docs/specs/a.md", "README.md"]), []);
});

test("full: the whole suite with coverage for every Python project and the workspace", () => {
  const dir = fixture();
  write(dir, "pnpm-workspace.yaml", "packages: []\n");
  write(dir, "scripts/docs.mjs", "");
  const steps = args(check.planFull(dir));
  assert.ok(steps.includes("backend: uv run pytest -q"));
  assert.ok(steps.includes("backend: uv run ruff check ."));
  assert.ok(steps.includes("backend: uv run bandit -q -c pyproject.toml -r app"));
  for (const script of ["typecheck", "lint", "test"]) assert.ok(steps.includes(`.: pnpm -r --if-present ${script}`));
  assert.ok(steps.includes(".: node scripts/docs.mjs check") && steps.includes(".: node scripts/architecture.mjs check"));
});

test("changedFiles: committed work on the branch, uncommitted edits and new files, but not what main already had", () => {
  const dir = mkdtempSync(join(tmpdir(), "feedback-git-"));
  git(dir, "init", "-q", "-b", "main");
  write(dir, "old.py", "1\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "init");
  git(dir, "switch", "-qc", "feat/x");
  write(dir, "committed.py", "1\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "feat: a");
  write(dir, "old.py", "2\n");
  write(dir, "fresh.py", "1\n");
  assert.deepEqual(check.changedFiles(dir), ["committed.py", "fresh.py", "old.py"]);
  git(dir, "switch", "-q", "main");
  assert.deepEqual(check.changedFiles(dir).sort(), ["fresh.py", "old.py"].sort(), "on main only what is not committed");
});

test("runSteps runs every step after a failure and reports which failed", () => {
  const seen = [];
  const exec = (_root, s) => { seen.push(s.name); return { name: s.name, ok: s.name !== "b", output: "boom", seconds: 0 }; };
  const result = check.runSteps(".", [{ name: "a" }, { name: "b" }, { name: "c" }], { exec, log: () => {} });
  assert.deepEqual(seen, ["a", "b", "c"]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.results.filter((r) => !r.ok).map((r) => r.name), ["b"]);
});

test("full --reuse skips a committed tree that already passed and never trusts a dirty tree", () => {
  const dir = mkdtempSync(join(tmpdir(), "feedback-reuse-"));
  git(dir, "init", "-q", "-b", "main");
  write(dir, "a.txt", "1\n");
  write(dir, ".gitignore", ".sdlc/run/\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "init");
  const { tree, clean } = check.treeOf(dir);
  assert.equal(clean, true);
  check.recordRun(dir, tree, true);
  const cli = () => execFileSync("node", [join(kit, "templates", "project", "scripts", "check.mjs"), "full", "--reuse", "--root", dir], { encoding: "utf8", stdio: "pipe" });
  assert.match(cli(), /already passed/);
  write(dir, "b.txt", "2\n");
  assert.match(cli(), /no step applies/, "a dirty tree is checked again (here: nothing to run in an empty project)");
  check.recordRun(dir, "deadbeef", false);
  assert.equal(check.readRuns(dir).deadbeef.ok, false);
});

// --- rolling integration -------------------------------------------------------------------
test("integrate: a run is needed for a commit the last run did not cover, and only when nobody is running", () => {
  const sha1 = "a".repeat(40);
  const sha2 = "b".repeat(40);
  let state = integrate.applyRequest(integrate.emptyState(), sha1);
  assert.equal(integrate.needsRunner(state), true);
  state = { ...state, running: { pid: process.pid, sha: sha1 } };
  assert.equal(integrate.needsRunner(state), false, "a live runner picks it up");
  state = { ...state, running: { pid: 2_000_000_000, sha: sha1 } };
  assert.equal(integrate.needsRunner(state), true, "a dead runner is replaced");
  state = integrate.applyResult(state, { ref: sha1, ok: true, failures: [], finishedAt: "t" });
  assert.equal(integrate.needsRunner(state), false, "already tested");
  assert.equal(integrate.needsRunner(integrate.applyRequest(state, sha2)), true);
});

test("integrate: requests during a run are merged into one more run for the newest commit", () => {
  let state = integrate.applyRequest(integrate.emptyState(), "1".repeat(40));
  const tested = [];
  const runs = integrate.runLoop({
    read: () => state,
    write: (s) => { state = s; },
    integrate: (sha) => {
      tested.push(sha[0]);
      if (tested.length === 1) for (const c of ["2", "3", "4"]) state = integrate.applyRequest(state, c.repeat(40)); // three merges while it runs
      return { ok: true, failures: [] };
    },
  });
  assert.equal(runs, 2);
  assert.deepEqual(tested, ["1", "4"], "the first, then only the newest");
  assert.equal(state.last.ref, "4".repeat(40));
  assert.equal(state.running, null);
});

test("integrate: a failed run is kept with its failures, unreported, and describes itself", () => {
  let state = integrate.applyRequest(integrate.emptyState(), "c".repeat(40));
  integrate.runLoop({ read: () => state, write: (s) => { state = s; }, integrate: () => ({ ok: false, failures: [{ name: "pytest with coverage (backend)", tail: "1 failed" }] }) });
  assert.equal(state.last.ok, false);
  assert.equal(state.last.reported, false);
  assert.match(integrate.describe(state), /RED on ccccccc \(main\): pytest with coverage \(backend\)/);
  assert.equal(integrate.runLoop({ read: () => state, write: () => assert.fail("no run"), integrate: () => assert.fail("no run") }), 0, "nothing new to test");
});

test("integrate: the state survives a write and a read", () => {
  const dir = mkdtempSync(join(tmpdir(), "feedback-state-"));
  const state = integrate.applyRequest(integrate.emptyState(), "d".repeat(40), "2026-11-11T00:00:00Z");
  integrate.writeState(dir, state);
  assert.deepEqual(integrate.readState(dir), state);
  assert.deepEqual(integrate.readState(mkdtempSync(join(tmpdir(), "feedback-empty-"))), integrate.emptyState());
  assert.match(readFileSync(join(dir, ".sdlc", "run", "integrate.json"), "utf8"), /"sha"/);
});

test("status shows the last integration run, and nothing when there is none", async () => {
  const status = await load("status.mjs");
  const dir = mkdtempSync(join(tmpdir(), "feedback-status-"));
  assert.equal(status.integrationLine(dir), "");
  integrate.writeState(dir, integrate.applyResult(integrate.applyRequest(integrate.emptyState(), "e".repeat(40)), { ref: "e".repeat(40), ok: false, failures: [{ name: "pnpm test" }], finishedAt: "t" }));
  assert.equal(status.integrationLine(dir), "RED on eeeeeee: pnpm test");
  integrate.writeState(dir, integrate.applyResult(integrate.emptyState(), { ref: "f".repeat(40), ok: true, failures: [], finishedAt: "t" }));
  assert.equal(status.integrationLine(dir), "green on fffffff");
});

// --- path-scoped CI ------------------------------------------------------------------------
const on = (files) => Object.entries(ci.classify(files)).filter(([, v]) => v).map(([k]) => k).sort();

test("ci: documents, the changelog and release bookkeeping start no job beyond the always-on documentation check", () => {
  assert.deepEqual(on(["docs/specs/a.md", "README.md"]), []);
  assert.deepEqual(on(["CHANGELOG.md", ".release-please-manifest.json"]), [], "a release pull request is cheap");
});

test("ci: each area switches on only the jobs it needs", () => {
  assert.deepEqual(on(["backend/app/x.py"]), ["backend", "e2e", "images", "security"]);
  assert.deepEqual(on(["apps/web/src/a.tsx"]), ["e2e", "images", "security", "web"]);
  assert.deepEqual(on(["apps/mobile/app/index.tsx"]), ["security", "web"], "a native app is neither an image nor an e2e target");
  assert.deepEqual(on(["agents/assistant/main.py"]), ["components", "security"]);
  assert.deepEqual(on(["deploy/charts/app/values.yaml"]), ["deploy", "security"]);
  assert.deepEqual(on(["validation/system.yaml"]), ["e2e", "gxp", "images", "security"]);
  assert.deepEqual(on(["backend/app/x.py", "agents/a/b.py"]), ["backend", "components", "e2e", "images", "security"]);
});

test("ci: a workflow change, a file nobody planned for and a non-pull-request event run everything", () => {
  const all = [...ci.FLAGS].sort();
  assert.deepEqual(on([".github/workflows/ci.yml"]), all);
  assert.deepEqual(on(["somewhere/new.thing"]), all);
  assert.deepEqual(on(["docs/a.md", "somewhere/new.thing"]), all);
  const out = execFileSync("node", [join(kit, "templates", "project", "scripts", "ci-changes.mjs")], { encoding: "utf8", env: { ...process.env, EVENT: "schedule", PR: "", REPO: "" } });
  assert.equal(out.trim().split("\n").filter((l) => l.endsWith("=true")).length, all.length);
});
