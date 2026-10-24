#!/usr/bin/env node
// Control Room runner (skill control-room): runs `claude -p "/sdlc:control-room tick"` in a project
// on a schedule, on the user's own machine (Windows, Linux, macOS).
//
// The OS scheduler starts a tick every N minutes; the tick itself checks the working-hours window
// from .sdlc/control-room.json, takes a lock so ticks never overlap, and logs to
// .sdlc/control-room/logs/ (git-ignored).
//
//   node runner.mjs install   --project <path> [--every 15] [--dry-run]   # Task Scheduler / systemd user timer (cron fallback) / launchd
//   node runner.mjs uninstall --project <path> [--dry-run]
//   node runner.mjs status    --project <path>
//   node runner.mjs tick      --project <path>                            # what the schedule runs
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path, { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SELF = fileURLToPath(import.meta.url);
const LOCK_STALE_MS = 2 * 60 * 60 * 1000;
const CONTROL_ROOM = path.join(path.dirname(SELF), "control-room.mjs");
/**
 * Tools a tick may use: the Git host only through control-room.mjs (open/check gates, never merge or
 * review), pushes only to feature and gate branches, no cluster tools, no downloads. This list is
 * defence in depth; the real boundary is the bot account's token, branch protection where the plan
 * offers it, and a dedicated OS user for the runner (skill control-room, "Runner").
 */
export const ALLOWED_TOOLS = [
  "Read", "Edit", "Write", "Glob", "Grep", "Skill", "Task", "TodoWrite", "PushNotification",
  `Bash(node ${CONTROL_ROOM} *)`, `Bash(node ${CONTROL_ROOM.replaceAll("\\", "/")} *)`, "Bash(node --test *)",
  "Bash(git status*)", "Bash(git diff*)", "Bash(git log*)", "Bash(git show*)", "Bash(git add *)", "Bash(git commit *)",
  "Bash(git switch *)", "Bash(git checkout -b *)", "Bash(git fetch*)", "Bash(git pull --ff-only*)",
  "Bash(git push origin feat/*)", "Bash(git push -u origin feat/*)", "Bash(git push origin gate/*)", "Bash(git push -u origin gate/*)",
  "Bash(pnpm *)", "Bash(uv run *)", "Bash(uv sync*)", "Bash(pre-commit run*)", "Bash(docker compose *)",
];
/** Always refused, even if a broader rule would match. */
export const DENIED_TOOLS = [
  "Bash(gh *)", "Bash(git push origin main*)", "Bash(git push origin HEAD:main*)", "Bash(git push --force*)", "Bash(git push -f*)",
  "Bash(git push * --force*)", "Bash(git push * -f*)", "Bash(git -c *)", "Bash(git config *)", "Bash(git reset --hard*)",
  "Bash(node -e*)", "Bash(node --eval*)", "Bash(curl *)", "Bash(wget *)", "Bash(kubectl *)", "Bash(helm *)", "WebFetch", "WebSearch",
];

export const taskName = (project, platform = process.platform) => `sdlc-control-room-${(platform === "win32" ? path.win32 : path.posix).basename(project).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

export function readSettings(project) {
  const file = join(project, ".sdlc", "control-room.json");
  const settings = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  return { autonomy: 2, ...settings, runner: { every: 15, from: 8, to: 20, weekdays: true, maxTurns: 60, ...(settings.runner ?? {}) } };
}

/** True when `date` falls inside the configured working window (hours are local time, `to` exclusive). */
export function inWindow(runner, date = new Date()) {
  const day = date.getDay();
  if (runner.weekdays && (day === 0 || day === 6)) return false;
  const hour = date.getHours();
  return hour >= runner.from && hour < runner.to;
}

export function claudeArgs(settings) {
  return ["-p", "/sdlc:control-room tick", "--max-turns", String(settings.runner.maxTurns),
    "--allowedTools", ALLOWED_TOOLS.join(","), "--disallowedTools", DENIED_TOOLS.join(",")];
}

/** What install creates, per platform - pure, so it can be tested and printed. */
export function schedulePlan(project, { every = 15, platform = process.platform, node = process.execPath, home = homedir() } = {}) {
  const name = taskName(project, platform);
  const tick = [node, SELF, "tick", "--project", project];
  if (platform === "win32") {
    const command = tick.map((a) => `"${a}"`).join(" ");
    return { kind: "schtasks", name, install: [["schtasks", ["/Create", "/F", "/TN", name, "/SC", "MINUTE", "/MO", String(every), "/TR", command]]], uninstall: [["schtasks", ["/Delete", "/F", "/TN", name]]], status: ["schtasks", ["/Query", "/TN", name]] };
  }
  if (platform === "darwin") {
    const plist = join(home, "Library", "LaunchAgents", `${name}.plist`);
    const args = tick.map((a) => `    <string>${a.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</string>`).join("\n");
    const content = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n  <key>Label</key><string>${name}</string>\n  <key>ProgramArguments</key><array>\n${args}\n  </array>\n  <key>StartInterval</key><integer>${every * 60}</integer>\n</dict></plist>\n`;
    return { kind: "launchd", name, files: { [plist]: content }, install: [["launchctl", ["load", "-w", plist]]], uninstall: [["launchctl", ["unload", "-w", plist]]], status: ["launchctl", ["list", name]] };
  }
  const unitDir = join(home, ".config", "systemd", "user");
  const quoted = tick.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ");
  return {
    kind: "systemd", name,
    files: {
      [join(unitDir, `${name}.service`)]: `[Unit]\nDescription=SDLC Control Room tick for ${project}\n\n[Service]\nType=oneshot\nExecStart=${quoted}\n`,
      [join(unitDir, `${name}.timer`)]: `[Unit]\nDescription=SDLC Control Room every ${every} minutes\n\n[Timer]\nOnCalendar=*:0/${every}\nPersistent=false\n\n[Install]\nWantedBy=timers.target\n`,
    },
    install: [["systemctl", ["--user", "daemon-reload"]], ["systemctl", ["--user", "enable", "--now", `${name}.timer`]]],
    uninstall: [["systemctl", ["--user", "disable", "--now", `${name}.timer`]]],
    status: ["systemctl", ["--user", "list-timers", `${name}.timer`]],
    cron: `*/${every} * * * * ${quoted} # ${name}`,
  };
}

function exec(command, args, options = {}) {
  const windowsShim = process.platform === "win32" && command === "claude";
  const result = spawnSync(windowsShim ? "cmd.exe" : command, windowsShim ? ["/d", "/s", "/c", "claude", ...args] : args, { encoding: "utf8", ...options });
  return { status: result.status ?? 1, out: `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? String(result.error) : ""}` };
}

/** Takes the tick lock; returns a release function, or null when another tick holds it. */
export function takeLock(project, now = Date.now()) {
  const dir = join(project, ".sdlc", "control-room");
  mkdirSync(dir, { recursive: true });
  const lock = join(dir, "runner.lock");
  if (existsSync(lock)) {
    const held = JSON.parse(readFileSync(lock, "utf8"));
    if (now - held.at < LOCK_STALE_MS) return null;
  }
  writeFileSync(lock, JSON.stringify({ pid: process.pid, at: now }));
  return () => rmSync(lock, { force: true });
}

function tick(project) {
  const settings = readSettings(project);
  if (!inWindow(settings.runner)) return 0;
  const release = takeLock(project);
  if (!release) return 0;
  const logs = join(project, ".sdlc", "control-room", "logs");
  mkdirSync(logs, { recursive: true });
  const log = join(logs, `${new Date().toISOString().slice(0, 10)}.log`);
  try {
    appendFileSync(log, `\n=== tick ${new Date().toISOString()} ===\n`);
    const { status, out } = exec("claude", claudeArgs(settings), { cwd: project, timeout: 3 * 60 * 60 * 1000 });
    appendFileSync(log, `${out}\n=== exit ${status} ===\n`);
    return status;
  } finally {
    release();
  }
}

function main() {
  const { positionals: [command], values: opts } = parseArgs({ allowPositionals: true, options: {
    project: { type: "string" }, every: { type: "string", default: "15" }, "dry-run": { type: "boolean", default: false } } });
  if (!opts.project) throw new Error("--project <path> is required");
  const project = resolve(opts.project);
  const plan = schedulePlan(project, { every: Number(opts.every) });
  if (command === "tick") return tick(project);
  if (command === "status") { const r = exec(...plan.status); console.log(r.out.trim() || `${plan.name}: not installed`); return 0; }
  if (command !== "install" && command !== "uninstall") throw new Error("command must be install, uninstall, status or tick");
  console.log(`${command} ${plan.kind} schedule '${plan.name}' for ${project}${opts["dry-run"] ? " (dry run)" : ""}:`);
  if (command === "install") for (const [file, content] of Object.entries(plan.files ?? {})) {
    console.log(`  write ${file}`);
    if (!opts["dry-run"]) { mkdirSync(resolve(file, ".."), { recursive: true }); writeFileSync(file, content); }
  }
  for (const [cmd, args] of plan[command]) {
    console.log(`  ${cmd} ${args.join(" ")}`);
    if (opts["dry-run"]) continue;
    const r = exec(cmd, args);
    if (r.status !== 0) {
      if (plan.kind === "systemd" && command === "install") {
        console.log(`systemd user timers are not available here (${r.out.trim()}). Add this line with 'crontab -e' instead:\n  ${plan.cron}`);
        return 1;
      }
      throw new Error(`${cmd} failed: ${r.out.trim()}`);
    }
  }
  if (command === "uninstall") for (const file of Object.keys(plan.files ?? {})) { console.log(`  remove ${file}`); if (!opts["dry-run"]) rmSync(file, { force: true }); }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  try { process.exitCode = main(); } catch (error) { console.error(`control-room runner: ${error.message}`); process.exitCode = 1; }
}
