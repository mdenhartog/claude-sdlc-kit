// One CI run per feature (templates/project/scripts/feature.mjs, ci-triage.mjs, lib/branches.mjs, and the
// parts of check.mjs, status.mjs, integrate.mjs and ci.yml that follow the feature branch).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const scripts = join(kit, "templates", "project", "scripts");
const load = (name) => import(pathToFileURL(join(scripts, name)).href);
const branches = await load("lib/branches.mjs");
const feature = await load("feature.mjs");
const triage = await load("ci-triage.mjs");
const check = await load("check.mjs");
const status = await load("status.mjs");
const integrate = await load("integrate.mjs");

const ID = { "user.email": "t@example.com", "user.name": "t", "commit.gpgsign": "false" };
const git = (cwd, ...args) => execFileSync("git", [...Object.entries(ID).flatMap(([k, v]) => ["-c", `${k}=${v}`]), ...args], { cwd, encoding: "utf8", stdio: "pipe" }).trim();
const write = (dir, f, text = "x\n") => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
const commit = (cwd, msg) => { git(cwd, "add", "-A"); git(cwd, "commit", "-qm", msg); };

const INDEX = "---\nintent: INT-003\nfeature: pdf-export\ntitle: PDF export\n---\n\n# PDF export\n";
const UNIT = (nn, name, deps = "—") => `# U-pdf-export-${nn}: ${name}\n\n- Layer: backend\n- Depends on: ${deps}\n- Parallel: no\n`;

// The long form of a new temp folder: on Windows os.tmpdir() can hold an 8.3 short name (MARCOD~1),
// while git reports worktree paths in long form, so paths compared with git output must be normalised.
const tempDir = (prefix) => realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));

function project() {
  const dir = tempDir("feature-ci-");
  git(dir, "init", "-q", "-b", "main");
  write(dir, "docs/plans/pdf-export/index.md", INDEX);
  write(dir, "docs/plans/pdf-export/U-pdf-export-01.md", UNIT("01", "Template"));
  write(dir, "docs/plans/pdf-export/U-pdf-export-02.md", UNIT("02", "Renderer", "U-pdf-export-01"));
  write(dir, ".gitignore", ".worktrees/\n.sdlc/run/\n");
  write(dir, "backend/app/base.py", "x = 0\n");
  commit(dir, "chore: start");
  return dir;
}

/** Builds a unit in its worktree: a red test commit and a green commit, both with the trailers. */
function buildUnit(wt, nn, file) {
  const trailers = `\n\nRefs: INT-003\nUnit: U-pdf-export-${nn}`;
  write(wt, `backend/tests/test_${nn}.py`, "def test_x():\n    assert True\n");
  commit(wt, `test: unit ${nn} red${trailers}`);
  write(wt, file, `value = "${nn}"\n`);
  commit(wt, `feat: unit ${nn} green${trailers}`);
}

// --- branch names ------------------------------------------------------------------------------

test("branch names: units live under unit/, features under feat|fix, the older unit name still counts", () => {
  assert.deepEqual(branches.parseUnitBranch("unit/INT-003/pdf-export/02"), { intent: "INT-003", feature: "pdf-export", nn: "02", unit: "U-pdf-export-02", legacy: false });
  assert.equal(branches.parseUnitBranch("origin/unit/INT-003/pdf-export/02")?.unit, "U-pdf-export-02");
  assert.equal(branches.parseUnitBranch("feat/INT-003/pdf-export/02")?.legacy, true);
  assert.equal(branches.parseUnitBranch("feat/INT-003/pdf-export"), null);
  assert.deepEqual(branches.parseFeatureBranch("feat/INT-003/pdf-export"), { kind: "feat", intent: "INT-003", feature: "pdf-export" });
  assert.deepEqual(branches.parseFeatureBranch("fix/INT-012/login"), { kind: "fix", intent: "INT-012", feature: "login" });
  assert.deepEqual(branches.parseFeatureBranch("feat/notes"), { kind: "feat", intent: "", feature: "notes" }, "the Control Room's feature branch");
  assert.equal(branches.parseFeatureBranch("unit/INT-003/pdf-export/02"), null);
  assert.deepEqual(branches.featureCandidates({ intent: "INT-003", feature: "pdf-export" }), ["feat/INT-003/pdf-export", "fix/INT-003/pdf-export", "feat/pdf-export"]);
  assert.deepEqual(branches.parseUnitId("U-pdf-export-02"), { feature: "pdf-export", nn: "02" });
});

test("a unit branch and its feature branch can exist side by side (no ref conflict)", () => {
  const dir = project();
  git(dir, "branch", "feat/INT-003/pdf-export");
  git(dir, "branch", "unit/INT-003/pdf-export/01", "feat/INT-003/pdf-export");
  assert.equal(branches.baseRef(dir, "unit/INT-003/pdf-export/01"), "feat/INT-003/pdf-export");
  assert.equal(branches.baseRef(dir, "chore/x"), "main");
});

// --- feature.mjs: start, unit, land, trailers -------------------------------------------------------

test("feature: units are built in their own worktree and land in the feature branch without a pull request", () => {
  const dir = project();
  const started = feature.start(dir, "pdf-export");
  assert.equal(started.branch, "feat/INT-003/pdf-export");
  assert.ok(started.created && existsSync(started.worktree));
  assert.equal(feature.start(dir, "pdf-export").created, false, "start twice reuses the branch");

  const u1 = feature.openUnit(dir, "U-pdf-export-01");
  assert.equal(u1.branch, "unit/INT-003/pdf-export/01");
  buildUnit(u1.worktree, "01", "backend/app/template.py");
  const landed = feature.land(dir, "U-pdf-export-01", { log: () => {} });
  assert.equal(landed.feature, "feat/INT-003/pdf-export");
  assert.ok(!existsSync(u1.worktree), "the unit's worktree is removed");
  assert.equal(git(dir, "branch", "--list", "unit/*"), "", "the unit branch is removed");
  assert.match(git(dir, "log", "-1", "--format=%B", "feat/INT-003/pdf-export"), /^Merge U-pdf-export-01 into feat\/INT-003\/pdf-export\n\nTemplate\n\nRefs: INT-003\nUnit: U-pdf-export-01/);
  assert.equal(git(dir, "rev-parse", "main"), git(dir, "rev-parse", "main@{0}"), "main is not touched");

  // the next unit starts from the feature branch, so it already has unit 01
  const u2 = feature.openUnit(dir, "U-pdf-export-02");
  assert.ok(existsSync(join(u2.worktree, "backend", "app", "template.py")));
  assert.deepEqual(check.changedFiles(u2.worktree), [], "unit 01's files are not unit 02's change");
  buildUnit(u2.worktree, "02", "backend/app/render.py");
  assert.deepEqual(check.changedFiles(u2.worktree), ["backend/app/render.py", "backend/tests/test_02.py"]);
  feature.land(dir, "U-pdf-export-02", { log: () => {} });

  assert.equal(feature.trailers(dir, "pdf-export"), "Refs: INT-003\nUnit: U-pdf-export-01\nUnit: U-pdf-export-02");
});

test("feature: landing refuses uncommitted work, an empty unit and a conflict (and leaves the feature branch clean)", () => {
  const dir = project();
  feature.start(dir, "pdf-export");
  const u1 = feature.openUnit(dir, "U-pdf-export-01");
  assert.throws(() => feature.land(dir, "U-pdf-export-01", { log: () => {} }), /nothing to land/);
  write(u1.worktree, "backend/app/base.py", "x = 1\n");
  assert.throws(() => feature.land(dir, "U-pdf-export-01", { log: () => {} }), /uncommitted changes/);
  commit(u1.worktree, "feat: one\n\nRefs: INT-003\nUnit: U-pdf-export-01");
  const fwt = feature.start(dir, "pdf-export").worktree;
  write(fwt, "backend/app/base.py", "x = 2\n");
  commit(fwt, "fix: same line on the feature branch");
  assert.throws(() => feature.land(dir, "U-pdf-export-01", { log: () => {} }), /does not merge cleanly[\s\S]*git rebase feat\/INT-003\/pdf-export/);
  assert.equal(git(fwt, "status", "--porcelain"), "", "the failed merge is aborted");
  assert.ok(existsSync(u1.worktree), "the unit stays for the fix");
});

test("feature: unknown units, missing plans and a unit before start give a clear message (exit 1)", () => {
  const dir = project();
  assert.throws(() => feature.openUnit(dir, "U-pdf-export-01"), /no feature branch yet: node scripts\/feature.mjs start pdf-export/);
  assert.throws(() => feature.openUnit(dir, "U-pdf-export-09"), /not a unit of the plan/);
  assert.throws(() => feature.start(dir, "nope"), /no plan for feature 'nope'/);
  const cli = spawnSync(process.execPath, [join(scripts, "feature.mjs"), "unit", "U-nope-01"], { cwd: dir, encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /^feature: no plan/);
  assert.equal(spawnSync(process.execPath, [join(scripts, "feature.mjs")], { cwd: dir, encoding: "utf8" }).status, 2);
});

test("feature: start --fix makes a fix/ feature branch; an existing Control Room branch feat/<feature> is reused", () => {
  const dir = project();
  assert.equal(feature.start(dir, "pdf-export", { fix: true }).branch, "fix/INT-003/pdf-export");
  const other = project();
  git(other, "branch", "feat/pdf-export");
  assert.equal(feature.start(other, "pdf-export").branch, "feat/pdf-export");
  assert.equal(feature.openUnit(other, "U-pdf-export-01").feature, "feat/pdf-export");
});

// --- status ------------------------------------------------------------------------------------

test("status: a unit landed in the feature branch is done; the unit branch shows only its own commits", () => {
  const dir = project();
  feature.start(dir, "pdf-export");
  buildUnit(feature.openUnit(dir, "U-pdf-export-01").worktree, "01", "backend/app/template.py");
  feature.land(dir, "U-pdf-export-01", { log: () => {} });
  const u2 = feature.openUnit(dir, "U-pdf-export-02");
  write(u2.worktree, "backend/tests/test_02.py", "def test_x():\n    assert False\n");
  commit(u2.worktree, "test: renderer red\n\nRefs: INT-003\nUnit: U-pdf-export-02");
  const { model } = status.collect(dir, { prs: false });
  const units = model.intents[0].features[0].units;
  assert.deepEqual(units.map((u) => u.status), ["done", "in-progress"]);
  assert.equal(units[1].stage, "red", "unit 01's green commit does not count for unit 02");
  assert.equal(units[1].branch, "unit/INT-003/pdf-export/02");
});

test("status: the feature's pull request is what waits for you; a draft does not", () => {
  const plans = [status.parsePlanFolder(INDEX, [["U-pdf-export-01.md", UNIT("01", "Template")]], "pdf-export")];
  const open = status.buildModel({ plans, prs: [{ head: "feat/INT-003/pdf-export", state: "OPEN", url: "https://example.com/pr/9", isDraft: false }] });
  assert.deepEqual(open.waitingForYou.map((w) => [w.id, w.feature, w.url]), [["all units", "pdf-export", "https://example.com/pr/9"]]);
  assert.equal(open.intents[0].features[0].pr, "https://example.com/pr/9");
  const draft = status.buildModel({ plans, prs: [{ head: "feat/INT-003/pdf-export", state: "OPEN", url: "u", isDraft: true }] });
  assert.equal(draft.waitingForYou.length, 0);
  assert.match(status.renderStatus(open), /\| all units \| PDF export \| pdf-export \| \[open\]\(https:\/\/example.com\/pr\/9\) \|/);
});

// --- integrate: requests per branch ---------------------------------------------------------------

test("integrate: a request for main never pushes out a feature branch; each branch keeps its newest commit", () => {
  const [a1, a2, m1] = ["a1", "a2", "m1"].map((c) => c.repeat(20));
  let state = integrate.applyRequest(integrate.emptyState(), a1, "t1", "feat/INT-003/pdf-export");
  state = integrate.applyRequest(state, m1, "t2", "main");
  state = integrate.applyRequest(state, a2, "t3", "feat/INT-003/pdf-export");
  assert.deepEqual(integrate.nextTarget(state), { sha: a2, at: "t1", branch: "feat/INT-003/pdf-export" }, "oldest waiting branch first, its newest commit");
  const tested = [];
  integrate.runLoop({ read: () => state, write: (s) => { state = s; }, integrate: (sha) => { tested.push(sha); return { ok: true, failures: [] }; }, now: () => "t9" });
  assert.deepEqual(tested, [a2, m1], "one run per branch, nothing lost");
  assert.deepEqual(state.tested, { "feat/INT-003/pdf-export": a2, main: m1 });
  assert.deepEqual(state.pending, {});
  assert.match(integrate.describe(state), /green on m1m1m1m \(main\)/);
});

test("integrate: a state file of an older kit (one request, no branches) still runs once", () => {
  let state = { ...integrate.emptyState(), requested: { sha: "b".repeat(40), at: "t" } };
  assert.equal(integrate.nextTarget(state)?.sha, "b".repeat(40));
  state = integrate.applyResult(state, { ref: "b".repeat(40), ok: true, failures: [] });
  assert.equal(integrate.nextTarget(state), null);
});

// --- ci-triage -------------------------------------------------------------------------------------

test("ci-triage: job names map to the areas of ci-changes", () => {
  assert.equal(triage.jobArea("backend"), "backend");
  assert.equal(triage.jobArea("backend (lint, types, security, tests)"), "backend", "a Bitbucket step name");
  assert.equal(triage.jobArea("helm"), "deploy");
  assert.equal(triage.jobArea("docs"), "");
  assert.equal(triage.jobArea("changes"), null);
});

test("ci-triage: a file named in the log goes to the unit that changed it, also as a sub-folder path", () => {
  const owners = triage.parseOwnership("\x1eU-pdf-export-01\nbackend/app/template.py\nbackend/tests/test_01.py\n\x1eU-pdf-export-02\nbackend/app/render.py\n\n\x1e\ndocs/user-guide/pdf.md\n\x1eU-pdf-export-02\napps/web/src/Export.tsx\n");
  assert.deepEqual([...owners.get("backend/app/render.py")], ["U-pdf-export-02"]);
  assert.deepEqual([...owners.get("docs/user-guide/pdf.md")], [], "a commit without a Unit trailer");
  assert.deepEqual(triage.namedFiles("FAILED tests/test_x.py\napp/render.py:12: error: Incompatible types", ["backend/app/render.py", "backend/app/template.py"]), ["backend/app/render.py"]);
  assert.deepEqual(triage.namedFiles("see app/render.pyc", ["backend/app/render.py"]), [], "a longer name is not a match");

  const result = triage.triage([
    { job: "backend", log: "backend/app/render.py:3: error: Name 'x' is not defined" },
    { job: "web", log: "1 test failed" },
    { job: "docs", log: "docs/user-guide/pdf.md:4 MD022/blanks-around-headings" },
    { job: "changes", log: "gh: rate limited" },
  ], owners);
  assert.deepEqual(result.rounds.map((r) => [r.unit, r.jobs.map((j) => `${j.job}: ${j.reason}`)]), [
    ["U-pdf-export-02", ["backend: named in the log", "web: in the job's area"]],
  ]);
  assert.deepEqual(result.unassigned, ["docs", "changes"], "no unit owns the docs page; the changes job tests no files");
  const text = triage.renderTriage(result, { title: "CI triage" });
  assert.match(text, /^CI triage: 4 failing job\(s\), 1 repair round\(s\)\./);
  assert.match(text, /Repair round U-pdf-export-02\n {2}- backend \(named in the log\): backend\/app\/render.py/);
  assert.match(text, /Push the feature branch once/);
});

test("ci-triage CLI: triages a saved log against the feature branch's commits and keeps the log", () => {
  const dir = project();
  feature.start(dir, "pdf-export");
  buildUnit(feature.openUnit(dir, "U-pdf-export-01").worktree, "01", "backend/app/template.py");
  feature.land(dir, "U-pdf-export-01", { log: () => {} });
  buildUnit(feature.openUnit(dir, "U-pdf-export-02").worktree, "02", "backend/app/render.py");
  feature.land(dir, "U-pdf-export-02", { log: () => {} });
  write(dir, "ci-backend.log", "FAILED tests/test_02.py::test_x - AssertionError\n");
  const r = spawnSync(process.execPath, [join(scripts, "ci-triage.mjs"), "--job", "backend", "--log", "ci-backend.log", "--head", "feat/INT-003/pdf-export", "--json"], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.rounds.map((x) => x.unit), ["U-pdf-export-02"]);
  assert.deepEqual(out.rounds[0].jobs[0].files, ["backend/tests/test_02.py"]);
  assert.match(readFileSync(join(dir, ".sdlc", "run", "ci-triage", "backend.log"), "utf8"), /AssertionError/);
  assert.equal(spawnSync(process.execPath, [join(scripts, "ci-triage.mjs"), "--log", "ci-backend.log"], { cwd: dir, encoding: "utf8" }).status, 2, "--job is needed per --log");
});

// --- CI workflow ------------------------------------------------------------------------------------

test("ci.yml: only pull requests to main run, a draft runs nothing, ready-for-review starts the run", () => {
  const yml = readFileSync(join(kit, "templates", "project", ".github", "workflows", "ci.yml"), "utf8");
  assert.match(yml, /pull_request:\n {4}branches: \[main\]\n {4}types: \[opened, synchronize, reopened, ready_for_review\]/);
  const jobs = yml.split("\njobs:\n")[1].split(/\n(?= {2}[a-z-]+:\n)/);
  assert.ok(jobs.length >= 9, "every job is checked");
  for (const job of jobs) {
    const name = job.split(":")[0];
    const gated = /if: github\.event\.pull_request\.draft != true/.test(job) || /needs: \[changes/.test(job);
    assert.ok(gated, `job ${name} skips drafts (own condition or needs changes)`);
  }
});

// --- a feature in progress, built with a kit that made a branch (and a pull request) per unit ---------

test("upgrade of a running feature: older unit branches move to unit/, worktrees follow, the build continues", () => {
  const remote = tempDir("feature-ci-remote-");
  git(remote, "init", "-q", "--bare", "-b", "main");
  const dir = project();
  git(dir, "remote", "add", "origin", remote);
  // unit 01 was merged to main through its own pull request (squash, trailer kept)
  write(dir, "backend/app/template.py", "t = 1\n");
  commit(dir, "feat: template\n\nRefs: INT-003\nUnit: U-pdf-export-01");
  git(dir, "branch", "feat/INT-003/pdf-export/01");
  // unit 02 is half built in a worktree, its branch also pushed (with a pull request) to the remote
  const wt = join(dir, ".worktrees", "u02");
  git(dir, "worktree", "add", "-q", "-b", "feat/INT-003/pdf-export/02", wt);
  write(wt, "backend/tests/test_02.py", "def test_x():\n    assert False\n");
  commit(wt, "test: renderer red\n\nRefs: INT-003\nUnit: U-pdf-export-02");
  git(dir, "push", "-q", "origin", "main", "feat/INT-003/pdf-export/02");
  git(dir, "fetch", "-q", "origin");

  const r = feature.start(dir, "pdf-export");
  assert.equal(r.branch, "feat/INT-003/pdf-export", "the feature branch can be made once the unit branches moved");
  assert.deepEqual(r.adopted.moved, [{ from: "feat/INT-003/pdf-export/02", to: "unit/INT-003/pdf-export/02" }]);
  assert.deepEqual(r.adopted.done, [{ from: "feat/INT-003/pdf-export/01", to: "unit/INT-003/pdf-export/01" }], "a unit already on main is only renamed out of the way");
  assert.deepEqual(r.adopted.remote, ["feat/INT-003/pdf-export/02"], "the remote's old branch is reported, not touched");
  assert.equal(git(wt, "rev-parse", "--abbrev-ref", "HEAD"), "unit/INT-003/pdf-export/02", "the worktree follows the rename");

  // the build continues: reopen, finish and land unit 02
  assert.equal(feature.openUnit(dir, "U-pdf-export-02").worktree, wt);
  write(wt, "backend/app/render.py", "r = 1\n");
  commit(wt, "feat: renderer green\n\nRefs: INT-003\nUnit: U-pdf-export-02");
  feature.land(dir, "U-pdf-export-02", { log: () => {} });
  const { model } = status.collect(dir, { prs: false });
  assert.deepEqual(model.intents[0].features[0].units.map((u) => u.status), ["done", "done"]);

  // with the user's consent the old remote branch goes, and the feature branch can be pushed
  assert.notEqual(spawnSync("git", ["push", "-q", "origin", "feat/INT-003/pdf-export"], { cwd: dir, encoding: "utf8" }).status, 0, "a ref conflict on the remote while the old branch exists");
  const closed = feature.start(dir, "pdf-export", { closeRemote: true });
  assert.deepEqual(closed.adopted.closed, ["feat/INT-003/pdf-export/02"]);
  git(dir, "push", "-q", "origin", "feat/INT-003/pdf-export");
  assert.match(git(remote, "branch", "--list"), /feat\/INT-003\/pdf-export$/m);
});

test("upgrade dry run: a feature built with a branch per unit gets a note on how to restart its build", async () => {
  const upgrade = await import(pathToFileURL(join(kit, "scripts", "lib", "upgrade.mjs")).href);
  const dir = project();
  write(dir, "backend/app/template.py", "t = 1\n");
  commit(dir, "feat: template\n\nRefs: INT-003\nUnit: U-pdf-export-01");
  git(dir, "branch", "feat/INT-003/pdf-export/01");
  git(dir, "branch", "feat/INT-003/pdf-export/02");
  const notes = upgrade.legacyUnitNotes(dir);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /^feature pdf-export is being built with a branch per unit \(feat\/INT-003\/pdf-export\/02\)\./);
  assert.match(notes[0], /\/sdlc:feature pdf-export/);
  assert.deepEqual(upgrade.legacyUnitNotes(project()), []);
});

test("feature: a plan that lives only on the feature branch (written there in phase 4) is found by start, unit, land and trailers", () => {
  const dir = project();
  git(dir, "branch", "feat/INT-003/pdf-export");
  git(dir, "rm", "-rq", "docs/plans");
  commit(dir, "chore: the plan is not on main");
  assert.equal(feature.start(dir, "pdf-export").created, false, "the existing feature branch is reused");
  const u1 = feature.openUnit(dir, "U-pdf-export-01");
  assert.equal(u1.branch, "unit/INT-003/pdf-export/01");
  buildUnit(u1.worktree, "01", "backend/app/template.py");
  feature.land(dir, "U-pdf-export-01", { log: () => {} });
  assert.match(git(dir, "log", "-1", "--format=%B", "feat/INT-003/pdf-export"), /^Merge U-pdf-export-01 into feat\/INT-003\/pdf-export\n\nTemplate\n/);
  assert.equal(feature.trailers(dir, "pdf-export"), "Refs: INT-003\nUnit: U-pdf-export-01");
  assert.throws(() => feature.start(dir, "nope"), /no plan for feature 'nope'/);
});
