#!/usr/bin/env node
// Installs gstack (garrytan/gstack, MIT) pinned to a reviewed commit, with telemetry, update checks,
// auto-upgrades and global hooks switched off (Windows, Linux, macOS).
//
// gstack installs globally into ~/.claude/skills/gstack. The kit uses only a selection of its skills
// (see the skill sdlc-flow, section "gstack"). This script:
//   1. checks Git, bash (Git Bash on Windows) and Bun (>= 1.4.2, gstack's tested version);
//   2. clones gstack and checks out the pinned commit (no floating branch);
//   3. writes privacy and footprint settings BEFORE ./setup runs;
//   4. runs ./setup without --team (no silent auto-update on session start);
//   5. does NOT add gstack's "use /browse for all browsing" rule to any CLAUDE.md.
// Re-running with a newer --commit is the only way to upgrade (review the diff first).
//
//   node scripts/install-gstack.mjs
//   node scripts/install-gstack.mjs --commit <sha> --force
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { cyan, green, hasTool, installHint, isWindows, run } from "./lib/kit.mjs";

const { values: opts } = parseArgs({
  options: {
    commit: { type: "string", default: "00100f1598dcfc192f0f0f2d3345b6825737932a" }, // gstack 1.91.186.0, reviewed 2026-10-24
    target: { type: "string", default: join(homedir(), ".claude", "skills", "gstack") },
    force: { type: "boolean", default: false },
  },
});
const { commit, target } = opts;

// Git Bash, not WSL: on Windows a bare `bash` may start WSL, where the tools are missing.
let bash = "bash";
if (isWindows) {
  bash = join(process.env.ProgramFiles ?? "C:\\Program Files", "Git", "bin", "bash.exe");
  if (!existsSync(bash)) throw new Error(`Git Bash not found at ${bash}. Install Git for Windows first.`);
} else if (!hasTool("bash")) {
  throw new Error("bash is required.");
}
if (!hasTool("git")) throw new Error(`git is required: ${installHint("git")}`);
if (!hasTool("bun")) throw new Error(`Bun is required (>= 1.4.2). Install it with: ${installHint("bun")}   (then open a new terminal)`);
const bunVersion = run("bun", ["--version"], { capture: true }).stdout.trim().replace(/-.*$/, "");
const [major, minor, patch] = bunVersion.split(".").map(Number);
if (major * 1e6 + minor * 1e3 + patch < 1004002) throw new Error(`Bun ${bunVersion} is too old; gstack is tested with 1.4.2+.`);

if (existsSync(target)) {
  if (!opts.force) throw new Error(`${target} already exists. Use --force to re-pin it to commit ${commit}.`);
  run("git", ["fetch", "--quiet", "origin"], { cwd: target });
} else {
  mkdirSync(dirname(target), { recursive: true });
  run("git", ["clone", "--quiet", "https://github.com/garrytan/gstack.git", target], { cwd: dirname(target) });
}
run("git", ["-c", "advice.detachedHead=false", "checkout", "--quiet", commit], { cwd: target });
const head = run("git", ["-C", target, "rev-parse", "HEAD"], { capture: true }).stdout.trim();
if (head !== commit) throw new Error(`Checked out ${head} instead of the pinned ${commit}.`);

console.log(cyan("==> Privacy and footprint settings (before setup)"));
const settings = {
  telemetry: "off", // no usage telemetry
  update_check: "false", // no version check on every skill start
  auto_upgrade: "false", // never upgrade silently; re-run this script with a reviewed commit
  team_mode: "false", // no per-session auto-update
  timeline_stop_hook: "no", // no global Stop hook (the kit has its own stop-check)
  plan_tune_hooks: "no", // no extra global hooks
  design_detector: "off", // no offer to install a third-party design engine
  founder_resources: "false", // no promotional resources in office-hours
};
for (const [key, value] of Object.entries(settings)) {
  run(bash, ["-lc", `./bin/gstack-config set ${key} ${value}`], { cwd: target });
}

console.log(cyan(`==> gstack ./setup (pinned ${commit.slice(0, 12)}, no --team)`));
run(bash, ["-lc", "./setup"], { cwd: target });

console.log("");
console.log(green(`gstack installed at ${target} (commit ${commit.slice(0, 12)}).`));
console.log("The kit uses: /office-hours, /plan-ceo-review, /plan-design-review, /design-consultation, /design-shotgun, /design-review, /cso.");
console.log("Do not add gstack's '/browse for all browsing' rule to CLAUDE.md; the kit uses the Playwright MCP and the Claude browser tools.");
