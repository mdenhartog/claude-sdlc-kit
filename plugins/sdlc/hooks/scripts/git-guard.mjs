// Git guard: blocks commits and pushes straight to main/master, force pushes, and
// commits whose staged changes contain secrets (when gitleaks is installed).
//
// Each git command is judged in the repository it runs in: the session's folder, changed by a
// preceding `cd <dir>` in the same command line and by `git -C <dir>`. Only the git command
// itself is read, so text in a heredoc or in another command never counts as a branch name.
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { block, git, isKitProject, readEvent, repoRoot } from "./lib.mjs";

/** Heredoc bodies are data for another program, not shell commands. */
function stripHeredocs(command) {
  return command.replace(/<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1[^\n]*\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g, "");
}

const unquote = (s) => s.replace(/^(['"])(.*)\1$/, "$2");

/** A directory as the shell wrote it: quotes, ~, and Git Bash's /c/... on Windows. */
function shellPath(raw, base) {
  let p = unquote(raw.trim());
  if (p === "~" || p.startsWith("~/")) p = path.join(homedir(), p.slice(1));
  if (process.platform === "win32") p = p.replace(/^\/([A-Za-z])(?=\/|$)/, (_, d) => `${d.toUpperCase()}:`);
  return path.resolve(base, p || homedir());
}

const ARG = String.raw`("[^"]*"|'[^']*'|\S+)`;

/** The git commands of a command line, each with the folder it runs in and its own arguments. */
function gitCommands(command, cwd) {
  const found = [];
  let dir = cwd;
  for (const segment of stripHeredocs(command).split(/&&|\|\||[;|\n]/)) {
    const cd = new RegExp(String.raw`^\s*[({]?\s*cd(?:\s+${ARG})?\s*$`).exec(segment);
    if (cd) { dir = shellPath(cd[1] ?? "", dir); continue; }
    // Also a git command inside another one (bash -c "git …", a subshell, $( … )), judged in the current folder.
    const m = /(?:^|[\s({"'`])git((?:\s.*)?)$/.exec(segment);
    if (!m) continue;
    let rest = m[1];
    let at = dir;
    // Options before the subcommand: -C <dir> moves the command, -c <key=value> is skipped.
    for (;;) {
      const opt = new RegExp(String.raw`^\s+(-C|-c)\s+${ARG}`).exec(rest);
      if (!opt) break;
      if (opt[1] === "-C") at = shellPath(opt[2], at);
      rest = rest.slice(opt[0].length);
    }
    const sub = /^\s+([a-z][\w-]*)/.exec(rest);
    if (sub) found.push({ dir: at, sub: sub[1], args: rest.slice(sub[0].length) });
  }
  return found;
}

function judge({ dir, sub, args }, sessionRoot) {
  if (sub !== "commit" && sub !== "push") return;
  const root = repoRoot(dir);
  if (!isKitProject(root)) return;
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"], root);
  const onTrunk = branch === "main" || branch === "master";
  const where = root === sessionRoot ? "" : ` in ${root}`;

  if (sub === "commit" && onTrunk) {
    block(`git-guard (sdlc-kit): committing directly on '${branch}'${where} is not allowed (trunk-based with PRs, see skill git-workflow).
Build a unit in its own worktree first: node scripts/feature.mjs start <feature>, then node scripts/feature.mjs unit U-<feature>-<nn>
(other work: git switch -c chore/<topic>, docs/<topic>, ...)`);
  }
  if (sub === "push" && (/[\s:](main|master)(\s|$)/.test(args) || (onTrunk && !/\s(-u|--set-upstream)(\s|$)/.test(args)))) {
    block(`git-guard (sdlc-kit): pushing to main/master${where} only happens through a PR with the merge queue.`);
  }
  if (sub === "push" && /\s(--force|-f)(\s|$)/.test(args) && !/--force-with-lease/.test(args)) {
    block(`git-guard (sdlc-kit): use --force-with-lease instead of --force, and never on shared branches.`);
  }
  if (sub === "commit") {
    try {
      execFileSync("gitleaks", ["git", "--pre-commit", "--staged", "--redact", "--no-banner"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      if (err.code === "ENOENT") return; // gitleaks not installed; pre-commit still covers it
      block(`git-guard (sdlc-kit): gitleaks found possible secrets in the staged changes${where}. Remove them, use the secret store and commit again.
${String(err.stdout || "").slice(0, 1500)}`);
    }
  }
}

const event = readEvent();
const command = event.tool_input?.command || "";
if (!/\bgit\b/.test(command)) process.exit(0);
const cwd = event.cwd || process.cwd();
const sessionRoot = repoRoot(cwd);
for (const cmd of gitCommands(command, cwd)) judge(cmd, sessionRoot);
process.exit(0);
