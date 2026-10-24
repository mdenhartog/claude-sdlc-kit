// Git guard: blocks commits and pushes straight to main/master, force pushes, and
// commits whose staged changes contain secrets (when gitleaks is installed).
import { execFileSync } from "node:child_process";
import path from "node:path";
import { block, git, isKitProject, readEvent, repoRoot } from "./lib.mjs";

const event = readEvent();
const command = event.tool_input?.command || "";
if (!/\bgit\b/.test(command)) process.exit(0);

const root = repoRoot(event.cwd || process.cwd());
if (!isKitProject(root)) process.exit(0);

const branch = git(["rev-parse", "--abbrev-ref", "HEAD"], root);
const onTrunk = branch === "main" || branch === "master";
const isCommit = /\bgit\s+(-C\s+\S+\s+)?commit\b/.test(command);
const isPush = /\bgit\s+(-C\s+\S+\s+)?push\b/.test(command);

if (isCommit && onTrunk) {
  block(`git-guard (sdlc-kit): direct committen op '${branch}' is niet toegestaan (trunk-based met PR's, zie skill git-workflow).
Maak eerst een branch of worktree: git switch -c feat/<feature>-<unit>`);
}
if (isPush && (/[\s:](main|master)(\s|$)/.test(command) || (onTrunk && !/\s-u\s|\s--set-upstream\s/.test(command)))) {
  block(`git-guard (sdlc-kit): pushen naar main/master gaat alleen via een PR met merge queue.`);
}
if (isPush && /\s(--force|-f)(\s|$)/.test(command) && !/--force-with-lease/.test(command)) {
  block(`git-guard (sdlc-kit): gebruik --force-with-lease in plaats van --force, en nooit op gedeelde branches.`);
}

if (isCommit) {
  try {
    execFileSync("gitleaks", ["git", "--pre-commit", "--staged", "--redact", "--no-banner"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    if (err.code === "ENOENT") process.exit(0); // gitleaks not installed; pre-commit still covers it
    block(`git-guard (sdlc-kit): gitleaks vond mogelijke secrets in de staged wijzigingen. Verwijder ze, gebruik de secret store en commit opnieuw.
${String(err.stdout || "").slice(0, 1500)}`);
  }
}
process.exit(0);
