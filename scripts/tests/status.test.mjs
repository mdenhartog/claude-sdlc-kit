// The build-status tooling that every generated project gets (templates/project/scripts/status.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(root, "templates", "project", "scripts", "status.mjs");
const { buildModel, parseBranch, parseIntent, parsePlan, parsePlanFolder, renderStatus, summary, unitStage } = await import(pathToFileURL(SCRIPT).href);

const PLAN = `---
intent: INT-003
feature: pdf-export
title: PDF export
---

# PDF export

### U-pdf-export-01: Invoice template
- Layer: backend
- Depends on: —
- Parallel: yes

### U-pdf-export-02: Renderer
- Layer: backend
- Depends on: U-pdf-export-01
- Parallel: no

### U-pdf-export-03: Download endpoint
- Layer: backend
- Depends on: U-pdf-export-02
- Parallel: no
`;
const intents = [parseIntent("---\nid: INT-003\ntitle: Invoicing\nstatus: confirmed\n---\n## What I want\n", "docs/intent/INT-003-invoicing.md")];
const plans = [parsePlan(PLAN)];

test("a branch name carries intent, feature and unit number", () => {
  assert.deepEqual(parseBranch("feat/INT-003/pdf-export/02"), { intent: "INT-003", feature: "pdf-export", unit: "U-pdf-export-02" });
  assert.deepEqual(parseBranch("fix/INT-012/login/10"), { intent: "INT-012", feature: "login", unit: "U-login-10" });
  assert.equal(parseBranch("origin/feat/INT-003/pdf-export/02")?.unit, "U-pdf-export-02", "a remote branch counts too");
  for (const bad of ["main", "feat/pdf-export-02", "chore/INT-003/x/01", "feat/INT-003/pdf-export"]) assert.equal(parseBranch(bad), null, bad);
});

test("a plan gives its intent, feature and units with dependencies", () => {
  assert.equal(plans[0].intent, "INT-003");
  assert.equal(plans[0].feature, "pdf-export");
  assert.deepEqual(plans[0].units.map((u) => [u.id, u.name, u.dependsOn]), [
    ["U-pdf-export-01", "Invoice template", []],
    ["U-pdf-export-02", "Renderer", ["U-pdf-export-01"]],
    ["U-pdf-export-03", "Download endpoint", ["U-pdf-export-02"]],
  ]);
  assert.equal(plans[0].units[0].parallel, true);
});

test("the TDD stage follows the commits on the branch, oldest first", () => {
  assert.equal(unitStage([]), "started");
  assert.equal(unitStage(["chore: scaffold", "docs: note"]), "started");
  assert.equal(unitStage(["test: renderer fails"]), "red");
  assert.equal(unitStage(["test: renderer fails", "feat: render invoice"]), "green");
  assert.equal(unitStage(["test: a", "feat: b", "refactor: c"]), "refactor");
  assert.equal(unitStage(["test: a", "feat: b", "refactor: c", "test: edge case"]), "red", "a new failing test starts the next cycle");
});

const base = { intents, plans, branches: [], doneUnits: new Set(), prs: [] };

test("without branches every unit is todo or waiting on its dependency", () => {
  const m = buildModel(base);
  const units = m.intents[0].features[0].units;
  assert.deepEqual(units.map((u) => u.status), ["todo", "waiting", "waiting"]);
  assert.deepEqual(units[1].waitingOn, ["U-pdf-export-01"]);
  assert.equal(m.intents[0].features[0].status, "todo");
});

test("a branch makes its unit in progress with the stage and worktree; the dependants stay waiting", () => {
  const m = buildModel({ ...base, doneUnits: new Set(["U-pdf-export-01"]),
    branches: [{ name: "feat/INT-003/pdf-export/02", worktree: "/p/.worktrees/feat/INT-003/pdf-export/02", subjects: ["test: renders", "feat: render"] }] });
  const f = m.intents[0].features[0];
  assert.deepEqual(f.units.map((u) => u.status), ["done", "in-progress", "waiting"]);
  assert.equal(f.units[1].stage, "green");
  assert.equal(f.units[1].worktree, "/p/.worktrees/feat/INT-003/pdf-export/02");
  assert.equal(f.status, "in-progress");
  assert.deepEqual(f.progress, { done: 1, total: 3 });
  assert.deepEqual(m.nowBuilding.map((u) => u.id), ["U-pdf-export-02"]);
});

test("an open pull request puts the unit in review and on the list of what waits for you", () => {
  const m = buildModel({ ...base, doneUnits: new Set(["U-pdf-export-01"]),
    branches: [{ name: "feat/INT-003/pdf-export/02", subjects: ["feat: x"] }],
    prs: [{ head: "feat/INT-003/pdf-export/02", state: "OPEN", url: "https://example.com/pr/7" }] });
  const unit = m.intents[0].features[0].units[1];
  assert.equal(unit.status, "review");
  assert.deepEqual(m.waitingForYou.map((w) => [w.id, w.url]), [["U-pdf-export-02", "https://example.com/pr/7"]]);
});

test("a merged pull request or a Unit trailer on main marks the unit done; all done finishes the feature and intent", () => {
  const m = buildModel({ ...base, doneUnits: new Set(["U-pdf-export-01", "U-pdf-export-02"]),
    prs: [{ head: "feat/INT-003/pdf-export/03", state: "MERGED" }] });
  assert.equal(m.intents[0].features[0].status, "done");
  assert.equal(m.intents[0].status, "done");
  assert.equal(m.nowBuilding.length, 0);
});

test("a branch without a planned unit is reported, an intent without a plan says so", () => {
  const m = buildModel({ ...base, plans: [], branches: [{ name: "feat/INT-003/pdf-export/02", subjects: [] }] });
  assert.equal(m.intents[0].status, "no-plan");
  assert.deepEqual(m.unplanned.map((b) => b.name), ["feat/INT-003/pdf-export/02"]);
});

test("the page shows what is built now first, then the split per intent and feature", () => {
  const m = buildModel({ ...base, doneUnits: new Set(["U-pdf-export-01"]),
    branches: [{ name: "feat/INT-003/pdf-export/02", worktree: "/p/.worktrees/x", subjects: ["test: a"] }] });
  const page = renderStatus(m);
  assert.match(page, /^# Build status\n/);
  assert.ok(page.indexOf("## Building now") < page.indexOf("## INT-003"));
  assert.match(page, /\| U-pdf-export-02 \| Renderer \| .*red/);
  assert.match(page, /1 of 3 units done/);
  assert.match(page, /waiting on U-pdf-export-02/);
  assert.ok(page.endsWith("\n") && !page.endsWith("\n\n"));
});

test("the page is markdownlint-clean in layout: blank lines around headings and tables", () => {
  const page = renderStatus(buildModel(base));
  for (const [i, line] of page.split("\n").entries()) {
    if (/^#{1,6} /.test(line)) assert.equal(page.split("\n")[i + 1], "", `blank line after: ${line}`);
  }
  assert.doesNotMatch(page, /\n\n\n/);
});

test("escape mode keeps run text from adding markup, links or mentions", () => {
  const evil = parsePlan(PLAN.replace("Renderer", "<b>hi</b> @owner [x](https://evil.example)"));
  const page = renderStatus(buildModel({ ...base, plans: [evil] }), { escape: true });
  assert.doesNotMatch(page, /<b>|@owner|\]\(https/);
});

test("the CLI reads a real repository: plan, worktree, TDD commits, merged unit trailer", () => {
  const dir = mkdtempSync(join(tmpdir(), "status-"));
  const g = (...a) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...a], { cwd: dir, stdio: "pipe", encoding: "utf8" });
  g("init", "-q", "-b", "main");
  mkdirSync(join(dir, "docs", "plans"), { recursive: true });
  mkdirSync(join(dir, "docs", "intent"), { recursive: true });
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "docs", "plans", "pdf-export.md"), PLAN);
  writeFileSync(join(dir, "docs", "intent", "INT-003-invoicing.md"), "---\nid: INT-003\ntitle: Invoicing\nstatus: confirmed\n---\n## What I want\n");
  g("add", "-A");
  g("commit", "-qm", "feat: first unit\n\nRefs: INT-003\nUnit: U-pdf-export-01");
  g("worktree", "add", "-q", "-b", "feat/INT-003/pdf-export/02", join(dir, ".worktrees", "u02"));
  writeFileSync(join(dir, ".worktrees", "u02", "t.txt"), "x");
  execFileSync("git", ["add", "-A"], { cwd: join(dir, ".worktrees", "u02") });
  execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "test: renderer"], { cwd: join(dir, ".worktrees", "u02") });
  const out = execFileSync("node", [SCRIPT, "--root", dir, "--stdout", "--no-prs"], { encoding: "utf8" });
  assert.match(out, /U-pdf-export-02 \| Renderer \| .*red/);
  assert.match(out, /U-pdf-export-01 \| Invoice template \| .*done/);
  execFileSync("node", [SCRIPT, "--root", join(dir, ".worktrees", "u02"), "--no-prs", "--quiet"], { encoding: "utf8" });
  assert.match(readFileSync(join(dir, "docs", "STATUS.md"), "utf8"), /Building now/, "written in the main worktree, also when run from another one");
});

test("the CLI reads a plan that so far lives only on its feature branch (with or without a worktree)", () => {
  const dir = mkdtempSync(join(tmpdir(), "status-branch-plan-"));
  const g = (cwd, ...a) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...a], { cwd, stdio: "pipe", encoding: "utf8" });
  const put = (base, f, text) => { mkdirSync(dirname(join(base, f)), { recursive: true }); writeFileSync(join(base, f), text); };
  const unit = (nn, name) => `# U-nuxt-${nn}: ${name}\n\n- Layer: frontend\n- Depends on: —\n- Parallel: yes\n`;
  g(dir, "init", "-q", "-b", "main");
  put(dir, "docs/intent/INT-003-invoicing.md", "---\nid: INT-003\ntitle: Invoicing\nstatus: confirmed\n---\n");
  put(dir, "docs/intent/INT-004-nuxt.md", "---\nid: INT-004\ntitle: Nuxt\nstatus: confirmed\n---\n");
  put(dir, "docs/plans/pdf-export.md", PLAN);
  g(dir, "add", "-A");
  g(dir, "commit", "-qm", "chore: start");
  // The feature branch carries the new plan; its copy of pdf-export is older than main's.
  g(dir, "checkout", "-q", "-b", "feat/INT-004/nuxt");
  put(dir, "docs/plans/pdf-export.md", PLAN.replace(/\n### U-pdf-export-03[\s\S]*$/, "\n"));
  put(dir, "docs/plans/nuxt/index.md", "---\nintent: INT-004\nfeature: nuxt\ntitle: Nuxt site\n---\n\n# Nuxt site\n");
  put(dir, "docs/plans/nuxt/U-nuxt-01.md", unit("01", "Shell"));
  put(dir, "docs/plans/nuxt/U-nuxt-02.md", unit("02", "Map page"));
  g(dir, "add", "-A");
  g(dir, "commit", "-qm", "docs: plan nuxt\n\nRefs: INT-004");
  g(dir, "commit", "-q", "--allow-empty", "-m", "Merge U-nuxt-01\n\nRefs: INT-004\nUnit: U-nuxt-01");
  g(dir, "branch", "unit/INT-004/nuxt/02");
  g(dir, "checkout", "-q", "main");
  g(dir, "commit", "-q", "--allow-empty", "-m", "chore: main moves on");

  const page = () => execFileSync("node", [SCRIPT, "--root", dir, "--stdout", "--no-prs"], { encoding: "utf8" });
  let out = page();
  assert.match(out, /## INT-004 — Nuxt/);
  assert.match(out, /U-nuxt-01 \| Shell \| ✅ done/);
  assert.match(out, /U-nuxt-02 \| Map page \| 🔨 in progress/);
  assert.doesNotMatch(out, /Branches without a planned unit/);
  assert.match(out, /U-pdf-export-03/, "a feature branch's stale copy of another feature's plan does not replace main's");

  // With a worktree on the feature branch, plan edits not yet committed there count too.
  const wt = join(dir, ".worktrees", "feat", "INT-004", "nuxt");
  g(dir, "worktree", "add", "-q", wt, "feat/INT-004/nuxt");
  put(wt, "docs/plans/nuxt/U-nuxt-03.md", unit("03", "Filters"));
  out = page();
  assert.match(out, /U-nuxt-03 \| Filters \| ⬜ todo/);
  assert.match(out, /1 of 3 units done/);
});

test("a dependency line with punctuation or a note after the ids still names the units", () => {
  const plan = parsePlan(PLAN.replace("- Depends on: U-pdf-export-02\n", "- Depends on: U-pdf-export-01, U-pdf-export-02; **blocked** by ADR-0053 (see notes).\n"));
  assert.deepEqual(plan.units[2].dependsOn, ["U-pdf-export-01", "U-pdf-export-02"]);
});

test("a plan that serves several intents (intents: [A, B]) counts under each intent, and once in the summary", () => {
  const index = "---\nintent: INT-002\nintents: [INT-002, INT-003]\nfeature: store-audit\n---\n\n# Store and audit\n";
  const unitFile = "# U-store-audit-01: Store\n\n- Layer: backend\n- Depends on: —\n- Parallel: yes\n";
  const plan = parsePlanFolder(index, [["U-store-audit-01.md", unitFile]], "store-audit");
  assert.deepEqual(plan.intents, ["INT-002", "INT-003"]);
  assert.equal(plan.intent, "INT-002", "the first intent stays the plan's main one");
  assert.deepEqual(parsePlan(PLAN).intents, ["INT-003"], "a plan with one intent lists just that one");
  const two = [
    parseIntent("---\nid: INT-002\ntitle: Store\nstatus: confirmed\n---\n", "INT-002-store.md"),
    parseIntent("---\nid: INT-003\ntitle: Audit\nstatus: confirmed\n---\n", "INT-003-audit.md"),
  ];
  const m = buildModel({ intents: two, plans: [plan], branches: [], doneUnits: new Set(["U-store-audit-01"]), prs: [] });
  for (const id of ["INT-002", "INT-003"]) {
    const i = m.intents.find((x) => x.id === id);
    assert.equal(i.status, "done", `${id} is done, not "no plan yet"`);
    assert.deepEqual(i.features.map((f) => f.feature), ["store-audit"]);
  }
  assert.match(summary(m), /1\/1 units done/, "a shared feature's units are counted once");
  assert.match(renderStatus(m), /## INT-003 — Audit\n\n✅ done · 1 of 1 units done/);
});
