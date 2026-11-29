// Upgrading an older generated project to the current kit (scripts/lib/upgrade.mjs, scripts/upgrade-project.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const lib = await import(pathToFileURL(join(kit, "scripts", "lib", "upgrade.mjs")).href);
const CLI = join(kit, "scripts", "upgrade-project.mjs");
const kitVersion = JSON.parse(readFileSync(join(kit, "plugins", "sdlc", ".claude-plugin", "plugin.json"), "utf8")).version;
const read = (dir, f) => readFileSync(join(dir, f), "utf8");
const write = (dir, f, text) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };

function git(dir, ...args) {
  return execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: "pipe" });
}

/** A project as an older kit version made it: old tooling scripts, an old .gitignore and package.json, then a scaffold commit. */
function oldProject({ edit = () => {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "upgrade-"));
  git(dir, "init", "-q", "-b", "main");
  for (const f of ["scripts/docs.mjs", "scripts/components.mjs", "scripts/audit.mjs", ".markdownlint-cli2.jsonc"]) {
    write(dir, f, `// old version of ${f}\n`);
  }
  write(dir, ".gitignore", "node_modules/\n.worktrees/\n");
  write(dir, "package.json", `${JSON.stringify({ name: "demo", scripts: { lint: "pnpm -r lint", docs: "custom" } }, null, 2)}\n`);
  write(dir, ".claude/settings.json", `${JSON.stringify({
    extraKnownMarketplaces: { "claude-sdlc-kit": { source: { source: "github", repo: "acme/claude-sdlc-kit", ref: "main" } } },
    enabledPlugins: { "sdlc@claude-sdlc-kit": true }, permissions: { deny: ["Read(./.env)"] },
  }, null, 2)}\n`);
  write(dir, "CLAUDE.md", "# Demo\n\n## Hard rules\n\n5. Never commit on `main`; one worktree per unit (`git-workflow`).\n\n## Commands\n\n- Check everything: `/sdlc:verify`\n");
  write(dir, ".sdlc/project.json", `${JSON.stringify({ kitVersion: "0.1.0", activeGuardrails: [], ignoredDependencies: [], fastChecks: [] }, null, 2)}\n`);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "chore: scaffold project from claude-sdlc-kit 0.1.0");
  edit(dir);
  return dir;
}

test("the manifest lists real template files and covers every tooling script", () => {
  const manifest = lib.loadManifest(kit);
  const files = lib.managedFiles(kit, manifest, () => true);
  assert.ok(files.length > 5);
  for (const f of files) assert.ok(existsSync(f.source), `${f.path} has a source in the kit`);
  const scripts = readdirSync(join(kit, "templates", "project", "scripts"), { recursive: true }).filter((f) => statSync(join(kit, "templates", "project", "scripts", f)).isFile());
  for (const s of scripts) assert.ok(files.some((f) => f.path === `scripts/${s.split("\\").join("/")}`), `scripts/${s} is managed, otherwise an old project never gets it`);
});

test("a dry run changes nothing and reports adds, updates and kept files", () => {
  const dir = oldProject({ edit: (d) => write(d, "scripts/components.mjs", "// my own change\n") });
  const before = git(dir, "status", "--porcelain");
  const plan = lib.makePlan({ kitRoot: kit, project: dir });
  const kind = (p) => plan.files.find((f) => f.path === p)?.kind;
  assert.equal(kind("scripts/status.mjs"), "add", "a script the old kit did not have is added");
  assert.equal(kind("scripts/docs.mjs"), "update", "an unchanged old script is replaced");
  assert.equal(kind("scripts/components.mjs"), "keep", "a locally changed script is kept");
  assert.equal(kind(".github/workflows/ci.yml"), undefined, "a workflow that the project never had is not added");
  assert.equal(read(dir, "scripts/docs.mjs"), "// old version of scripts/docs.mjs\n");
  assert.equal(git(dir, "status", "--porcelain"), before, "the dry run wrote nothing");
});

test("apply updates files, merges settings, records hashes and keeps local changes next to the kit version", () => {
  const dir = oldProject({ edit: (d) => write(d, "scripts/components.mjs", "// my own change\n") });
  const result = lib.applyPlan(lib.makePlan({ kitRoot: kit, project: dir }), { kitRoot: kit, project: dir });
  assert.equal(read(dir, "scripts/docs.mjs"), read(join(kit, "templates", "project"), "scripts/docs.mjs"));
  assert.ok(existsSync(join(dir, "scripts", "status.mjs")));
  assert.equal(read(dir, "scripts/components.mjs"), "// my own change\n");
  assert.equal(read(dir, `.sdlc/upgrade/${kitVersion}/scripts/components.mjs`), read(join(kit, "templates", "project"), "scripts/components.mjs"));
  assert.match(read(dir, ".gitignore"), /^docs\/STATUS\.md$/m);
  assert.match(read(dir, ".gitignore"), /^node_modules\/$/m, "existing lines stay");
  const pkg = JSON.parse(read(dir, "package.json"));
  assert.equal(pkg.scripts.status, "node scripts/status.mjs");
  assert.equal(pkg.scripts.docs, "custom", "a script the project defines is never overwritten");
  const settings = JSON.parse(read(dir, ".claude/settings.json"));
  assert.equal(settings.extraKnownMarketplaces["claude-sdlc-kit"].source.repo, "acme/claude-sdlc-kit");
  assert.ok(!JSON.stringify(settings).includes("{{"), "no placeholder is left in the merged settings");
  assert.ok(settings.extraKnownMarketplaces["superpowers-dev"], "missing marketplaces are added");
  assert.equal(settings.enabledPlugins["superpowers@superpowers-dev"], true);
  assert.equal(settings.permissions.deny[0], "Read(./.env)", "existing rules stay first");
  assert.ok(settings.permissions.deny.includes("Bash(git push --force:*)"), "missing kit rules are added");
  assert.equal(JSON.parse(read(dir, ".sdlc/project.json")).kitVersion, kitVersion);
  assert.match(read(dir, "CLAUDE.md"), /Refs: INT-nnn/);
  assert.match(read(dir, "CLAUDE.md"), /`\/sdlc:status`/);
  const recorded = JSON.parse(read(dir, ".sdlc/kit-files.json"));
  assert.equal(recorded.kitVersion, kitVersion);
  assert.ok(recorded.files["scripts/docs.mjs"] && !recorded.files["scripts/components.mjs"], "a kept file is not recorded as the kit version");
  assert.ok(result.kept.includes("scripts/components.mjs"));
});

test("a second run finds nothing to do, and the recorded hashes protect a later local change", () => {
  const dir = oldProject();
  lib.applyPlan(lib.makePlan({ kitRoot: kit, project: dir }), { kitRoot: kit, project: dir });
  const again = lib.makePlan({ kitRoot: kit, project: dir });
  assert.deepEqual(again.files.filter((f) => f.kind !== "current").map((f) => f.path), []);
  assert.equal(again.merges.length, 0);
  write(dir, "scripts/docs.mjs", "// edited after the upgrade\n");
  assert.equal(lib.makePlan({ kitRoot: kit, project: dir }).files.find((f) => f.path === "scripts/docs.mjs").kind, "keep");
});

test("a project scaffolded without an owner gets the kit repository as its plugin source", () => {
  const dir = oldProject({ edit: (d) => {
    write(d, ".claude/settings.json", `${JSON.stringify({ extraKnownMarketplaces: { "claude-sdlc-kit": { source: { source: "github", repo: "OWNER/claude-sdlc-kit", ref: "main" } } } }, null, 2)}\n`);
    git(d, "commit", "-qam", "chore: owner unknown");
  } });
  lib.applyPlan(lib.makePlan({ kitRoot: kit, project: dir }), { kitRoot: kit, project: dir });
  const repo = JSON.parse(read(dir, ".claude/settings.json")).extraKnownMarketplaces["claude-sdlc-kit"].source.repo;
  assert.doesNotMatch(repo, /^OWNER\//);
  assert.match(repo, /^[\w.-]+\/[\w.-]+$/);
});

test("without the scaffold commit or recorded hashes a differing file is kept, never overwritten", () => {
  const dir = mkdtempSync(join(tmpdir(), "upgrade-nobase-"));
  git(dir, "init", "-q", "-b", "main");
  write(dir, "scripts/docs.mjs", "// unknown origin\n");
  write(dir, ".sdlc/project.json", "{}\n");
  assert.equal(lib.makePlan({ kitRoot: kit, project: dir }).files.find((f) => f.path === "scripts/docs.mjs").kind, "keep");
});

test("the CLI refuses a dirty tree, defaults to a dry run and applies on a branch", () => {
  const dir = oldProject();
  const cli = (...args) => execFileSync("node", [CLI, "--project", dir, ...args], { encoding: "utf8", stdio: "pipe" });
  assert.match(cli(), /dry run/i);
  assert.equal(git(dir, "status", "--porcelain").trim(), "");
  write(dir, "dirty.txt", "x");
  assert.throws(() => cli("--apply", "--no-hooks"), /uncommitted/i);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "chore: wip");
  const out = cli("--apply", "--no-hooks");
  assert.match(out, new RegExp(`chore/kit-${kitVersion.replace(/\./g, "\\.")}`));
  assert.equal(git(dir, "branch", "--show-current").trim(), `chore/kit-${kitVersion}`);
  assert.ok(existsSync(join(dir, "scripts", "status.mjs")));
  const model = JSON.parse(readFileSync(join(dir, "docs", "architecture", "model.json"), "utf8"));
  assert.equal(model.enforce, "warn", "an older project gets a draft architecture model that warns until its baseline is approved");
  assert.match(out, /\/sdlc:architecture baseline/);
  assert.match(out, /claude plugin update sdlc@claude-sdlc-kit/, "tells how to bring the plugin hooks up to date");
});

test("hooks the project installs itself are left alone: no pre-commit install over them", () => {
  const dir = oldProject();
  assert.deepEqual(lib.ownHooks(dir), [], "no hooks yet");
  write(dir, ".git/hooks/pre-commit", "#!/usr/bin/env bash\n# File generated by pre-commit: https://pre-commit.com\n");
  write(dir, ".git/hooks/pre-commit.sample", "#!/bin/sh\n");
  assert.deepEqual(lib.ownHooks(dir), [], "hooks from pre-commit and samples do not count");
  const own = "#!/bin/sh\n# Installed by npm run setup\nexec node scripts/hook.mjs push\n";
  write(dir, ".git/hooks/pre-push", own);
  assert.deepEqual(lib.ownHooks(dir), ["pre-push"]);
  const out = execFileSync("node", [CLI, "--project", dir, "--apply"], { encoding: "utf8", stdio: "pipe" });
  assert.match(out, /installs its own Git hooks \(pre-push\)/);
  assert.equal(read(dir, ".git/hooks/pre-push"), own, "the project's hook is untouched");
  assert.ok(!existsSync(join(dir, ".git", "hooks", "pre-push.legacy")), "and not moved aside");
});

test("a project that is newer than this kit is not downgraded", () => {
  const dir = oldProject({ edit: (d) => { write(d, ".sdlc/project.json", `${JSON.stringify({ kitVersion: "99.0.0" })}\n`); git(d, "commit", "-qam", "chore: newer"); } });
  assert.throws(() => execFileSync("node", [CLI, "--project", dir], { encoding: "utf8", stdio: "pipe" }), /newer/i);
});

test("a new project records its kit files so the first upgrade can tell local changes from kit text", () => {
  const dir = mkdtempSync(join(tmpdir(), "upgrade-new-"));
  cpSync(join(kit, "templates", "project"), dir, { recursive: true });
  write(dir, ".sdlc/project.json", "{}\n");
  write(dir, ".claude/settings.json", "{}\n");
  lib.recordKitFiles({ kitRoot: kit, project: dir });
  const recorded = JSON.parse(read(dir, ".sdlc/kit-files.json"));
  assert.equal(recorded.kitVersion, kitVersion);
  assert.ok(recorded.files["scripts/status.mjs"]);
  assert.deepEqual(relative(dir, dir), "");
  assert.equal(lib.makePlan({ kitRoot: kit, project: dir }).files.filter((f) => f.kind === "keep" || f.kind === "update").length, 0);
});

test("CLAUDE.md of kit 0.5/0.6 (a branch per unit) moves to one feature branch and pull request per feature", () => {
  const old = "5. Never commit on `main`; one worktree per unit (`git-workflow`). Branch `feat/INT-nnn/<feature>/<nn>`; every commit has `Refs: INT-nnn` and `Unit: U-<feature>-<nn>` trailers, so `docs/STATUS.md` shows what is being built.";
  const dir = oldProject({ edit: (d) => { write(d, "CLAUDE.md", `# Demo\n\n## Hard rules\n\n${old}\n\n## Commands\n\n- What is being built now (intent → feature → unit): \`/sdlc:status\`\n`); git(d, "commit", "-qam", "docs: rule 5 of kit 0.6"); } });
  const plan = lib.makePlan({ kitRoot: kit, project: dir });
  assert.deepEqual(plan.notes, []);
  lib.applyPlan(plan, { kitRoot: kit, project: dir });
  const text = read(dir, "CLAUDE.md");
  assert.ok(!text.includes("Branch `feat/INT-nnn/<feature>/<nn>`"));
  assert.match(text, /node scripts\/feature\.mjs start <feature>/);
  assert.match(text, /branch `unit\/INT-nnn\/<feature>\/<nn>`/);
  const template = read(kit, "templates/project/CLAUDE.md");
  const rule5 = text.split("\n").find((l) => l.startsWith("5. "));
  assert.ok(template.includes(rule5), "the migrated rule is the template's rule");
});
