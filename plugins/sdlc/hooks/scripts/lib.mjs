// Shared helpers for the sdlc plugin hooks. Hooks receive the event as JSON on stdin;
// exit code 2 + stderr blocks the action and shows the message to Claude.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function readEvent() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

export function git(args, cwd) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

export function repoRoot(cwd) {
  return git(["rev-parse", "--show-toplevel"], cwd);
}

// Projects opt in by having the kit's marker file; hooks stay silent elsewhere.
export function isKitProject(root) {
  return Boolean(root) && existsSync(path.join(root, ".sdlc", "project.json"));
}

export function isDisabled(root, name) {
  return existsSync(path.join(root, ".sdlc", `${name}-off`));
}

export function block(message) {
  process.stderr.write(message.trim() + "\n");
  process.exit(2);
}

// What the current branch is compared with. A unit branch unit/<INT-nnn>/<feature>/<nn> is compared
// with its feature branch (feat|fix/<INT-nnn>/<feature> or feat/<feature>), so the units that already
// landed there do not count as this unit's work; any other branch with main. Mirrors the project's
// scripts/lib/branches.mjs (hooks cannot import project files).
export function branchBase(root) {
  const exists = (ref) => Boolean(git(["rev-parse", "--verify", "-q", `${ref}^{commit}`], root));
  const pick = (names) => names.flatMap((n) => [n, `origin/${n}`]).find(exists) ?? null;
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"], root) ?? "";
  const unit = /^unit\/(INT-\d+)\/([a-z0-9][a-z0-9-]*)\/\d+$/.exec(branch);
  const feature = unit ? pick([`feat/${unit[1]}/${unit[2]}`, `fix/${unit[1]}/${unit[2]}`, `feat/${unit[2]}`]) : null;
  return feature ?? ["origin/main", "main", "origin/master", "master"].find(exists) ?? null;
}

export function toPosix(p) {
  return p.split(path.sep).join("/");
}
