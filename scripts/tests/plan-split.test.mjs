// Splitting a plan of the older layout (one file per feature) into a folder with an index and a file per unit,
// and the upgrade of a project that still has such plans (scripts/lib/plan-split.mjs, scripts/lib/upgrade.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { splitPlan, buildWaves } = await import(pathToFileURL(join(kit, "scripts", "lib", "plan-split.mjs")).href);
const lib = await import(pathToFileURL(join(kit, "scripts", "lib", "upgrade.mjs")).href);
const status = await import(pathToFileURL(join(kit, "templates", "project", "scripts", "status.mjs")).href);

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
- Criteria:
  1. Given a invoice When rendered Then a template is used

### U-pdf-export-02: Renderer | fast
- Layer: backend
- Depends on: U-pdf-export-01
- Parallel: no

### U-pdf-export-03: Download button
- Layer: web
- Depends on: U-pdf-export-01
- Parallel: yes

## Placement

| Responsibility | Component |
|---|---|
| render | backend |
`;

const write = (dir, f, text) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
const named = (split) => Object.fromEntries(split.files.map((f) => [f.path, f.text]));

test("a plan becomes an index plus one file per unit", () => {
  const split = splitPlan(PLAN, "pdf-export");
  assert.equal(split.feature, "pdf-export");
  assert.equal(split.units, 3);
  const files = named(split);
  assert.deepEqual(Object.keys(files), ["index.md", "U-pdf-export-01.md", "U-pdf-export-02.md", "U-pdf-export-03.md"]);
  assert.match(files["U-pdf-export-01.md"], /^---\nintent: INT-003\nfeature: pdf-export\n---\n\n# U-pdf-export-01: Invoice template\n\n- Layer: backend/);
  assert.match(files["U-pdf-export-01.md"], /1\. Given a invoice When rendered/);
  assert.doesNotMatch(files["U-pdf-export-01.md"], /U-pdf-export-02/, "a unit file holds only its own unit");
});

test("the index lists the units, the waves and keeps the other sections of the plan", () => {
  const index = named(splitPlan(PLAN, "pdf-export", { specExists: true }))["index.md"];
  assert.match(index, /^---\nintent: INT-003\nfeature: pdf-export\nspec: docs\/specs\/pdf-export\.md\n---\n\n# PDF export\n/);
  assert.match(index, /\| \[U-pdf-export-02\]\(U-pdf-export-02\.md\) \| Renderer \\\| fast \| backend \| U-pdf-export-01 \| no \| 2 \|/);
  assert.match(index, /1\. Wave 1 — in parallel: U-pdf-export-01/);
  assert.match(index, /2\. Wave 2 \(after wave 1\) — in parallel: U-pdf-export-03; one at a time: U-pdf-export-02/);
  assert.match(index, /## Placement\n\n\| Responsibility/);
  assert.ok(index.endsWith("\n") && !index.endsWith("\n\n") && !/\n\n\n/.test(index));
});

test("waves ignore unknown dependencies and survive a cycle", () => {
  const w = buildWaves([{ id: "A", dependsOn: ["B", "X"] }, { id: "B", dependsOn: ["A"] }, { id: "C", dependsOn: [] }]);
  assert.equal(w.get("C"), 1);
  assert.ok(w.get("A") >= 1 && w.get("B") >= 1);
});

test("a file without unit sections is not a plan", () => {
  assert.equal(splitPlan("# Notes\n\nNothing here.\n", "notes"), null);
});

test("the status page reads the folder the same way it read the single file", () => {
  const split = splitPlan(PLAN, "pdf-export");
  const flat = status.parsePlan(PLAN);
  const folder = status.parsePlanFolder(named(split)["index.md"], split.files.filter((f) => f.path.startsWith("U-")).map((f) => [f.path, f.text]), "pdf-export");
  assert.equal(folder.intent, "INT-003");
  assert.equal(folder.feature, "pdf-export");
  assert.equal(folder.title, "PDF export", "the title is the H1 of the index");
  assert.deepEqual(folder.units, flat.units);
});

test("the generated files pass markdownlint with the project configuration", () => {
  const dir = mkdtempSync(join(tmpdir(), "plan-lint-"));
  for (const f of splitPlan(PLAN, "pdf-export").files) write(dir, `docs/plans/pdf-export/${f.path}`, f.text);
  execFileSync("npx", ["--yes", "markdownlint-cli2", "--config", join(kit, "templates", "project", ".markdownlint-cli2.jsonc"), "docs/plans/**/*.md"], { cwd: dir, stdio: "pipe", shell: process.platform === "win32" });
});

test("upgrading a project splits its flat plans, leaves existing folders alone and is idempotent", () => {
  const dir = mkdtempSync(join(tmpdir(), "plan-upgrade-"));
  const g = (...a) => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...a], { cwd: dir, stdio: "pipe" });
  g("init", "-q", "-b", "main");
  write(dir, ".sdlc/project.json", `${JSON.stringify({ kitVersion: "0.1.0" })}\n`);
  write(dir, "docs/plans/pdf-export.md", PLAN);
  write(dir, "docs/plans/login.md", PLAN.replace(/pdf-export/g, "login"));
  write(dir, "docs/plans/login/index.md", "---\nfeature: login\n---\n\n# Login\n");
  write(dir, "docs/plans/README.md", "# Plans\n");
  write(dir, "docs/specs/pdf-export.md", "# Spec\n");
  const plan = lib.makePlan({ kitRoot: kit, project: dir });
  assert.deepEqual(plan.splits.map((s) => s.from), ["docs/plans/pdf-export.md"], "login already has a folder, README is no plan");
  const result = lib.applyPlan(plan, { kitRoot: kit, project: dir });
  assert.deepEqual(result.split, ["docs/plans/pdf-export.md"]);
  assert.ok(!existsSync(join(dir, "docs/plans/pdf-export.md")));
  assert.ok(existsSync(join(dir, "docs/plans/pdf-export/U-pdf-export-03.md")));
  assert.match(readFileSync(join(dir, "docs/plans/pdf-export/index.md"), "utf8"), /spec: docs\/specs\/pdf-export\.md/);
  assert.ok(existsSync(join(dir, "docs/plans/login.md")), "a plan next to an existing folder is not touched");
  assert.equal(lib.makePlan({ kitRoot: kit, project: dir }).splits.length, 0);
  const plans = status.readPlans(join(dir, "docs", "plans"));
  assert.deepEqual(plans.map((p) => [p.feature, p.units.length]).sort(), [["login", 3], ["pdf-export", 3]], "both layouts are read");
});
