#!/usr/bin/env node
// Checks the tools the kit needs and, with --install, installs what is missing (Windows, Linux, macOS).
//
//   node scripts/check-tools.mjs              # check only
//   node scripts/check-tools.mjs --install    # also install what can be installed safely
//
// Installs user-level tools (pnpm, uv, pre-commit) everywhere, and system tools through winget (Windows)
// or Homebrew (macOS). On Linux system packages (git, gh, docker) are only printed: they need sudo.
// Docker Desktop and the Claude desktop app are never installed for you; the script tells you what to do.
// Exit code 0 when every required tool is ready, 1 otherwise.
import { parseArgs } from "node:util";
import { dockerRunning, green, hasTool, installHint, isWindows, preCommitInstallArgs, preCommitInstallHint, red, run, step, workingPreCommit, yellow } from "./lib/kit.mjs";

const { values: opts } = parseArgs({ options: { install: { type: "boolean", default: false }, help: { type: "boolean", short: "h", default: false } } });
if (opts.help) {
  console.log("Usage: node scripts/check-tools.mjs [--install]");
  process.exit(0);
}

const mac = process.platform === "darwin";
const out = (command, args) => run(command, args, { capture: true, allowFail: true });
const major = (text) => Number((/(\d+)\./.exec(text) ?? [])[1] ?? 0);

// auto: command that installs the tool on this platform, or null when it must be done by hand.
// ready: returns a short status string when the tool works, or null when it does not.
const tools = [
  {
    name: "Git", cmd: "git", required: true,
    auto: isWindows ? ["winget", "install", "--id", "Git.Git", "-e"] : mac ? ["brew", "install", "git"] : null,
    ready: () => (hasTool("git") ? out("git", ["--version"]).stdout.trim() : null),
  },
  {
    name: "Node.js 22+", cmd: "node", required: true,
    auto: isWindows ? ["winget", "install", "--id", "OpenJS.NodeJS.LTS", "-e"] : mac ? ["brew", "install", "node"] : null,
    ready: () => (major(process.version) >= 22 ? `node ${process.version}` : null),
  },
  {
    name: "pnpm", cmd: "pnpm", required: true,
    auto: hasTool("npm") ? ["npm", "install", "-g", "pnpm"] : null,
    ready: () => (hasTool("pnpm") ? `pnpm ${out("pnpm", ["--version"]).stdout.trim()}` : null),
  },
  {
    name: "uv (Python)", cmd: "uv", required: true,
    auto: isWindows ? ["winget", "install", "--id", "astral-sh.uv", "-e"] : mac ? ["brew", "install", "uv"] : ["sh", "-c", "curl -LsSf https://astral.sh/uv/install.sh | sh"],
    ready: () => (hasTool("uv") ? out("uv", ["--version"]).stdout.trim() : null),
  },
  {
    name: "pre-commit", cmd: "pre-commit", required: true,
    // --force also repairs a broken launcher ("uv trampoline failed to canonicalize script path" after Python moved);
    // --python pins a released Python with wheels for every hook dependency (no C compiler needed).
    auto: hasTool("uv") ? ["uv", ...preCommitInstallArgs] : null,
    manual: `If it is installed but fails to start: ${preCommitInstallHint}. "Access denied" on pre-commit.exe means antivirus or company policy blocks the file: ask IT to allow ~/.local/bin/pre-commit.exe.`,
    ready: () => {
      const command = workingPreCommit(); // present but not running counts as missing
      return command ? `${out(command, ["--version"]).stdout.trim()}${command === "pre-commit" ? "" : " (not on PATH yet: reopen the terminal)"}` : null;
    },
  },
  {
    name: "Docker (running)", cmd: "docker", required: true,
    auto: null,
    manual: isWindows || mac ? "Install Docker Desktop, start it and wait until it says 'running'." : "Install Docker Engine and make sure the daemon runs (then: sudo usermod -aG docker $USER, log in again).",
    ready: () => (dockerRunning() ? "docker daemon is running" : null),
  },
  {
    name: "GitHub CLI", cmd: "gh", required: false,
    auto: isWindows ? ["winget", "install", "--id", "GitHub.cli", "-e"] : mac ? ["brew", "install", "gh"] : null,
    ready: () => (hasTool("gh") ? "gh installed" : null),
  },
  {
    name: "GitHub login", cmd: "gh", required: false,
    auto: null,
    manual: "Run: gh auth login   (new-project then knows the owner for image names; otherwise pass --owner)",
    ready: () => {
      if (!hasTool("gh")) return null;
      const status = out("gh", ["auth", "status"]);
      return status.status === 0 ? (/account (\S+)/.exec(status.output) ?? [, "logged in"])[1] : null;
    },
  },
  {
    name: "Claude Code", cmd: "claude", required: false,
    auto: null,
    manual: "Install the Claude desktop app (Code tab) or the CLI: https://claude.com/claude-code",
    ready: () => (hasTool("claude") ? "claude CLI found" : null),
  },
];

const pad = (text) => text.padEnd(18);
let installed = 0;
const problems = [];

step(`Checking tools on ${process.platform}`);
for (const tool of tools) {
  let status = tool.ready();
  if (status === null && opts.install && tool.auto && hasTool(tool.auto[0])) {
    console.log(yellow(`  ${pad(tool.name)}missing, installing: ${tool.auto.join(" ")}`));
    const result = run(tool.auto[0], tool.auto.slice(1), { allowFail: true });
    if (result.status === 0) installed++;
    // A fresh install is often not on this shell's PATH yet, so check again through a new process.
    status = result.status === 0 ? tool.ready() ?? "installed (reopen the terminal to use it)" : null;
  }
  if (status !== null) {
    console.log(green(`  ok   ${pad(tool.name)}${status}`));
    continue;
  }
  const how = tool.manual ?? (tool.auto && !opts.install ? `run again with --install, or: ${tool.auto.join(" ")}` : installHint(tool.cmd) || "see the kit manual");
  console.log((tool.required ? red : yellow)(`  ${tool.required ? "MISS" : "warn"} ${pad(tool.name)}${how}`));
  if (tool.required) problems.push(tool.name);
}

if (installed > 0) console.log(yellow("\nSomething was installed: close and reopen your terminal, then run this script again."));
if (problems.length > 0) {
  console.log(red(`\nNot ready: ${problems.join(", ")}`));
  process.exit(1);
}
console.log(green("\nAll required tools are ready. Continue with Part B."));
