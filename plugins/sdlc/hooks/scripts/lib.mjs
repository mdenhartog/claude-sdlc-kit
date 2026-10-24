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

export function toPosix(p) {
  return p.split(path.sep).join("/");
}
