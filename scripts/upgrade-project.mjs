#!/usr/bin/env node
// Brings a project made with an older claude-sdlc-kit up to this kit version (what /sdlc:upgrade runs).
// A dry run by default: it shows what would be added, replaced, merged and kept. With --apply it works on
// a branch chore/kit-<version> and leaves the changes uncommitted for you to review.
//
//   node scripts/upgrade-project.mjs --project ~/projects/notes              dry run
//   node scripts/upgrade-project.mjs --project ~/projects/notes --apply      apply on a branch
import { parseArgs } from "node:util";
import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { applyPlan, compareVersions, kitVersionOf, makePlan, ownHooks } from "./lib/upgrade.mjs";
import { cyan, green, red, run, step, which, yellow } from "./lib/kit.mjs";

const usage = `Usage: node scripts/upgrade-project.mjs [--project <dir>] [--apply] [--allow-dirty] [--no-branch]
       [--no-hooks] [--update-plugin]`;

try {
  const { values: opts } = parseArgs({
    options: {
      project: { type: "string" },
      apply: { type: "boolean", default: false },
      "allow-dirty": { type: "boolean", default: false },
      "no-branch": { type: "boolean", default: false },
      "no-hooks": { type: "boolean", default: false },
      "update-plugin": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (opts.help) { console.log(usage); process.exit(0); }

  const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const project = resolve(opts.project ?? process.cwd());
  if (!existsSync(join(project, ".sdlc", "project.json"))) throw new Error(`${project} is not a claude-sdlc-kit project (.sdlc/project.json is missing)`);
  const version = kitVersionOf(kitRoot);

  const plan = makePlan({ kitRoot, project });
  if (plan.from !== "unknown" && compareVersions(plan.from, version) > 0) throw new Error(`The project is on kit ${plan.from}, which is newer than this kit (${version}). Update the kit first (git pull in ${kitRoot}).`);

  const sign = { add: "+ add   ", update: "~ replace", keep: "! keep   ", current: "= current" };
  step(`${opts.apply ? "Upgrading" : "Dry run:"} ${project} from kit ${plan.from} to ${version}`);
  for (const f of plan.files.filter((x) => x.kind !== "current")) {
    console.log(`  ${sign[f.kind]} ${f.path}${f.kind === "keep" ? `   (changed locally; the kit version goes to .sdlc/upgrade/${version}/${f.path})` : ""}`);
  }
  for (const m of plan.merges) console.log(`  ~ merge   ${m.path}: ${m.summary}`);
  for (const sp of plan.splits) console.log(`  > split    ${sp.from} -> ${sp.folder}/ (index.md + ${sp.units} unit file(s))`);
  for (const note of plan.notes) console.log(yellow(`  ? ${note}`));
  const current = plan.files.filter((f) => f.kind === "current").length;
  if (current) console.log(`  ${current} managed file(s) already current`);
  const changes = plan.files.filter((x) => x.kind !== "current").length + plan.merges.length + plan.splits.length;
  if (changes === 0) console.log(green("Nothing to do: the project is current."));

  if (!opts.apply) {
    if (changes) console.log(`\nThis was a dry run. Apply with: node scripts/upgrade-project.mjs --project "${project}" --apply`);
    process.exit(0);
  }

  const status = run("git", ["status", "--porcelain"], { cwd: project, capture: true, allowFail: true }).stdout.trim();
  if (status && !opts["allow-dirty"]) throw new Error("The project has uncommitted changes. Commit or stash them first, or use --allow-dirty.");
  let branch = "";
  if (!opts["no-branch"]) {
    branch = `chore/kit-${version}`;
    run("git", ["switch", "-c", branch], { cwd: project, capture: true });
  }

  const result = applyPlan(plan, { kitRoot, project });
  console.log(green(`Added ${result.added.length}, replaced ${result.updated.length}, merged ${result.merged.length}, kept ${result.kept.length} local change(s), split ${result.split.length} plan(s) into unit files.`));

  // An older project has no architecture model yet: draft one from its folders (enforce "warn" until the baseline is approved).
  const architecture = join(project, "scripts", "architecture.mjs");
  if (existsSync(architecture) && !existsSync(join(project, "docs", "architecture", "model.json"))) {
    run("node", [architecture, "init", "--root", project], { cwd: project });
    console.log(yellow("Draft architecture model written (docs/architecture/model.json, warn only). Complete and approve it with /sdlc:architecture baseline."));
  }

  const hookCommand = ["pre-commit", "install", "--hook-type", "pre-commit", "--hook-type", "commit-msg", "--hook-type", "pre-push"];
  const own = ownHooks(project);
  if (own.length) {
    console.log(yellow(`The project installs its own Git hooks (${own.join(", ")}); left as they are, pre-commit install not run. Rerun the project's own hook set-up if it needs the new kit hooks.`));
  } else if (result.added.concat(result.updated).includes(".pre-commit-config.yaml") || !existsSync(join(project, ".git", "hooks", "commit-msg")) || !existsSync(join(project, ".git", "hooks", "pre-push"))) {
    if (opts["no-hooks"]) console.log(`Git hooks not installed (--no-hooks). Run in the project: ${hookCommand.join(" ")}`);
    else if (which("pre-commit")) {
      const r = run(hookCommand[0], hookCommand.slice(1), { cwd: project, capture: true, allowFail: true });
      console.log(r.status === 0 ? "Git hooks (pre-commit, commit-msg, pre-push) installed." : yellow(`The Git hooks could not be installed. Run in the project: ${hookCommand.join(" ")}`));
    } else console.log(yellow(`pre-commit not found. Install it (uv tool install --force --python 3.13 pre-commit), then run in the project: ${hookCommand.join(" ")}`));
  }

  const marketplace = ["plugin", "marketplace", "update", "claude-sdlc-kit"];
  const update = ["plugin", "update", "sdlc@claude-sdlc-kit"];
  console.log(`\n${cyan("The plugin hooks (TDD guard, git guard, stop check, status refresh) come with the sdlc plugin, not with the project.")}`);
  if (opts["update-plugin"] && which("claude")) {
    for (const args of [marketplace, update]) {
      const r = run("claude", args, { capture: true, allowFail: true });
      console.log(`  claude ${args.join(" ")}: ${r.status === 0 ? "ok" : red("failed")}`);
    }
  } else {
    console.log(`  Update them with:  claude ${marketplace.join(" ")}\n                     claude ${update.join(" ")}   (or run /plugin in Claude Code)`);
  }
  console.log("  Then restart Claude Code in the project so the new hooks are active.");

  console.log(`\nNext: review the changes${branch ? ` on branch ${branch}` : ""} (git diff), run  node scripts/status.mjs  and the project's checks, then commit:`);
  console.log(`  git add -A && git commit -m "chore: upgrade to claude-sdlc-kit ${version}"`);
  if (result.kept.length) console.log(yellow(`Merge the kit versions of ${result.kept.length} locally changed file(s) from .sdlc/upgrade/${version}/ by hand, then delete that folder.`));
} catch (err) {
  console.error(red(err.message));
  process.exit(1);
}
