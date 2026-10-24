import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ALLOWED_TOOLS, claudeArgs, inWindow, readSettings, schedulePlan, takeLock, taskName } from "./runner.mjs";

const at = (iso) => new Date(iso);

test("working window: weekdays and local hours, end exclusive", () => {
  const runner = { from: 8, to: 20, weekdays: true };
  assert.equal(inWindow(runner, at("2026-10-26T09:00:00")), true); // Monday
  assert.equal(inWindow(runner, at("2026-10-26T20:00:00")), false);
  assert.equal(inWindow(runner, at("2026-10-26T07:59:00")), false);
  assert.equal(inWindow(runner, at("2026-10-25T10:00:00")), false); // Sunday
  assert.equal(inWindow({ ...runner, weekdays: false }, at("2026-10-25T10:00:00")), true);
});

test("settings default to autonomy level 2 and a bounded run", () => {
  const dir = mkdtempSync(join(tmpdir(), "runner-"));
  try {
    assert.equal(readSettings(dir).autonomy, 2);
    assert.equal(readSettings(dir).runner.maxTurns, 60);
    mkdirSync(join(dir, ".sdlc"));
    writeFileSync(join(dir, ".sdlc", "control-room.json"), JSON.stringify({ autonomy: 1, runner: { maxTurns: 20 } }));
    assert.deepEqual([readSettings(dir).autonomy, readSettings(dir).runner.maxTurns, readSettings(dir).runner.every], [1, 20, 15]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("claude is started headless with an explicit tool allowlist and no production tools", () => {
  const args = claudeArgs(readSettings(tmpdir()));
  assert.deepEqual(args.slice(0, 2), ["-p", "/sdlc:control-room tick"]);
  const tools = args[args.indexOf("--allowedTools") + 1];
  assert.ok(!/kubectl|helm|WebFetch|curl/.test(tools));
  assert.ok(ALLOWED_TOOLS.includes("PushNotification"));
});

test("schedule plans per platform", () => {
  const project = "/home/dev/projects/My App";
  const win = schedulePlan("C:\\Projects\\my-app", { platform: "win32", node: "C:\\node.exe" });
  assert.equal(win.kind, "schtasks");
  assert.deepEqual(win.install[0][1].slice(0, 8), ["/Create", "/F", "/TN", "sdlc-control-room-my-app", "/SC", "MINUTE", "/MO", "15"]);
  const linux = schedulePlan(project, { platform: "linux", node: "/usr/bin/node", home: "/home/dev" });
  assert.equal(linux.kind, "systemd");
  const timer = Object.entries(linux.files).find(([f]) => f.endsWith(".timer"))[1];
  assert.match(timer, /OnCalendar=\*:0\/15/);
  const service = Object.entries(linux.files).find(([f]) => f.endsWith(".service"))[1];
  assert.match(service, /ExecStart=\/usr\/bin\/node .* tick --project "\/home\/dev\/projects\/My App"/);
  assert.match(linux.cron, /^\*\/15 \* \* \* \* /);
  const mac = schedulePlan(project, { platform: "darwin", node: "/opt/node", home: "/Users/dev", every: 10 });
  assert.match(Object.values(mac.files)[0], /<integer>600<\/integer>/);
  assert.equal(taskName("/x/My App!", "linux"), "sdlc-control-room-my-app");
  assert.equal(taskName("C:\\Projects\\My App", "win32"), "sdlc-control-room-my-app");
});

test("ticks never overlap; a stale lock is taken over", () => {
  const dir = mkdtempSync(join(tmpdir(), "runner-lock-"));
  try {
    const release = takeLock(dir, 1_000);
    assert.ok(release);
    assert.equal(takeLock(dir, 2_000), null);
    assert.ok(takeLock(dir, 1_000 + 3 * 60 * 60 * 1000), "stale after two hours");
    release();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
