// Shared helpers for the kit's scripts. Cross-platform (Windows, Linux, macOS), no shell strings:
// commands are resolved once and started with an argument array.
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { extname, join } from "node:path";

export const isWindows = process.platform === "win32";
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text);
export const cyan = paint(36);
export const green = paint(32);
export const yellow = paint(33);
export const red = paint(31);

export function step(message) {
  console.log(cyan(`==> ${message}`));
}

/** Default parent folder for projects: C:\Projects on Windows, ~/projects elsewhere. */
export function projectsRoot() {
  return isWindows ? "C:\\Projects" : join(homedir(), "projects");
}

const resolved = new Map();

/** Full path of a command on PATH, or null. */
export function which(command) {
  if (resolved.has(command)) return resolved.get(command);
  const probe = isWindows
    ? spawnSync("where.exe", [command], { encoding: "utf8" })
    : spawnSync("sh", ["-c", 'command -v "$1"', "sh", command], { encoding: "utf8" });
  const first = probe.status === 0 ? probe.stdout.split(/\r?\n/).find((line) => line.trim()) : undefined;
  let found = first ? first.trim() : null;
  if (found && isWindows) {
    // `where` lists an extension-less shim first for npm packages; prefer an executable variant.
    const candidates = probe.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    found = candidates.find((c) => /\.(exe|cmd|bat)$/i.test(c)) ?? found;
  }
  resolved.set(command, found);
  return found;
}

export const hasTool = (command) => which(command) !== null;

function quoteForCmd(arg) {
  if (/^[\w@./:=,+\\-]+$/.test(arg)) return arg;
  return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
}

/**
 * Runs a command with an argument array.
 * options: cwd, env (merged), capture (return output instead of streaming), input (stdin text),
 * allowFail (do not throw on a non-zero exit code).
 * Returns { status, stdout, stderr, output }.
 */
export function run(command, args = [], options = {}) {
  const { cwd, env, capture = false, input, allowFail = false } = options;
  const exe = which(command) ?? command;
  const spawnOptions = {
    cwd,
    env: env ? { ...process.env, ...env } : process.env,
    encoding: "utf8",
    input,
    maxBuffer: 256 * 1024 * 1024,
    stdio: capture || input !== undefined ? ["pipe", "pipe", "pipe"] : "inherit",
  };
  let result;
  if (isWindows && /\.(cmd|bat)$/i.test(exe)) {
    // .cmd shims (pnpm, npm, claude) only run through cmd.exe; quote every argument ourselves.
    const line = [exe, ...args].map(quoteForCmd).join(" ");
    result = spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `"${line}"`], {
      ...spawnOptions,
      windowsVerbatimArguments: true,
    });
  } else {
    result = spawnSync(exe, args, spawnOptions);
  }
  if (result.error) {
    if (allowFail) return { status: 1, stdout: "", stderr: String(result.error), output: String(result.error) };
    throw new Error(`'${command}' could not be started: ${result.error.message}`);
  }
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  const status = result.status ?? 1;
  if (status !== 0 && !allowFail) {
    const tail = `${stdout}${stderr}`.trim().split(/\r?\n/).slice(-25).join("\n");
    throw new Error(`'${command} ${args.join(" ")}' failed with exit code ${status}${tail ? `\n${tail}` : ""}`);
  }
  return { status, stdout, stderr, output: `${stdout}${stderr}` };
}

/**
 * Python for the pre-commit tool environment. Pinned to a released version that every hook dependency
 * ships wheels for: left to itself uv may pick a brand-new Python (3.15) for which pyyaml has no wheel yet,
 * and then building it needs a C compiler (Microsoft C++ Build Tools on Windows).
 */
export const PRE_COMMIT_PYTHON = "3.13";
export const preCommitInstallArgs = ["tool", "install", "--force", "--python", PRE_COMMIT_PYTHON, "pre-commit"];
export const preCommitInstallHint = `uv ${preCommitInstallArgs.join(" ")}`;

/**
 * A pre-commit that starts, as a command for run(): from PATH, else straight from uv's tool folder
 * (a fresh install is often not on this process's PATH yet). Null when none starts.
 */
export function workingPreCommit() {
  const candidates = [];
  if (hasTool("pre-commit")) candidates.push("pre-commit");
  if (hasTool("uv")) {
    const bin = run("uv", ["tool", "dir", "--bin"], { capture: true, allowFail: true }).stdout.trim();
    if (bin) candidates.push(join(bin, isWindows ? "pre-commit.exe" : "pre-commit"));
  }
  return candidates.find((c) => run(c, ["--version"], { capture: true, allowFail: true }).status === 0) ?? null;
}

/** owner/repo of a GitHub remote URL (https or ssh), or null. */
export function githubRepoOf(url) {
  return /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(url ?? "")?.[1] ?? null;
}

/** The GitHub repository the kit was cloned from (owner/repo): the plugin marketplace of every project. */
export function kitRepoOf(kitRoot) {
  const url = run("git", ["-C", kitRoot, "remote", "get-url", "origin"], { capture: true, allowFail: true }).stdout.trim();
  return githubRepoOf(url) ?? "mdenhartog/claude-sdlc-kit";
}

/** The logged-in GitHub user (gh), else git config github.user, else null. */
export function githubLogin() {
  if (hasTool("gh") && run("gh", ["auth", "status"], { capture: true, allowFail: true }).status === 0) {
    const login = run("gh", ["api", "user", "--jq", ".login"], { capture: true, allowFail: true }).stdout.trim();
    if (login) return login;
  }
  return run("git", ["config", "--get", "github.user"], { capture: true, allowFail: true }).stdout.trim() || null;
}

/** True when the Docker daemon answers (installed is not enough). */
export const dockerRunning = () => hasTool("docker") && run("docker", ["info"], { capture: true, allowFail: true }).status === 0;

/** First free TCP port on 127.0.0.1 among the preferred port and two fixed alternatives. */
export async function freePort(preferred) {
  for (const candidate of [preferred, (preferred + 50000) % 65535, (preferred + 40000) % 65535]) {
    const free = await new Promise((resolve) => {
      const server = createServer();
      server.once("error", () => resolve(false));
      server.listen(candidate, "127.0.0.1", () => server.close(() => resolve(true)));
    });
    if (free) return candidate;
  }
  throw new Error(`No free port found near ${preferred}`);
}

export function today(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const textExtensions = new Set([".md", ".json", ".yaml", ".yml", ".toml", ".py", ".ts", ".tsx", ".mjs", ".css", ".html", ".tpl", ".conf", ".env", ".example", ""]);

/** True for files the scaffolder fills in (text by extension, never binary content). */
export function isTemplateText(name, buffer) {
  if (!textExtensions.has(extname(name)) && name !== "Dockerfile") return false;
  return !buffer.includes(0);
}

/** Install hints for missing tools on the current platform. */
export function installHint(tool) {
  const hints = {
    win32: {
      uv: "winget install --id astral-sh.uv -e",
      pnpm: "npm install -g pnpm",
      docker: "https://docs.docker.com/desktop/setup/install/windows-install/",
      git: "winget install --id Git.Git -e",
      node: "winget install --id OpenJS.NodeJS.LTS -e",
      bun: "winget install --id Oven-sh.Bun -e",
      "pre-commit": "uv tool install --force --python 3.13 pre-commit",
    },
    darwin: {
      uv: "brew install uv",
      pnpm: "npm install -g pnpm",
      docker: "https://docs.docker.com/desktop/setup/install/mac-install/",
      git: "xcode-select --install",
      node: "brew install node@22",
      bun: "curl -fsSL https://bun.sh/install | bash",
      "pre-commit": "uv tool install --force --python 3.13 pre-commit",
    },
    linux: {
      uv: "curl -LsSf https://astral.sh/uv/install.sh | sh",
      pnpm: "npm install -g pnpm   (or: corepack enable pnpm)",
      docker: "https://docs.docker.com/engine/install/  (then: sudo usermod -aG docker $USER)",
      git: "sudo apt install git   (or your distribution's package manager)",
      node: "https://nodejs.org/en/download (Node.js 22 LTS) or your distribution's nodejs package",
      bun: "curl -fsSL https://bun.sh/install | bash",
      "pre-commit": "uv tool install --force --python 3.13 pre-commit",
    },
  };
  return (hints[process.platform] ?? hints.linux)[tool] ?? "";
}
