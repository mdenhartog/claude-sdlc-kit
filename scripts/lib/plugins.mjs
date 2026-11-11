// Installs the Claude Code plugins a project enables in .claude/settings.json, so the first session
// starts with them instead of depending on a trust prompt (which the VS Code extension does not always
// show). Marketplaces are added at the ref the settings pin; a plugin the user already has from another
// marketplace (for example superpowers through claude.ai) is not installed twice but switched off for
// this project in .claude/settings.local.json, which is personal and never committed.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { hasTool, isWindows, run } from "./kit.mjs";

/** The claude CLI: on PATH, else the binary shipped inside the VS Code (or Cursor) extension. Null when absent. */
export function findClaude() {
  if (hasTool("claude")) return "claude";
  const binary = isWindows ? "claude.exe" : "claude";
  for (const editor of [".vscode", ".vscode-insiders", ".cursor", ".windsurf"]) {
    const extensions = join(homedir(), editor, "extensions");
    if (!existsSync(extensions)) continue;
    const found = readdirSync(extensions)
      .filter((d) => d.startsWith("anthropic.claude-code-"))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .reverse()
      .map((d) => join(extensions, d, "resources", "native-binary", binary))
      .find((p) => existsSync(p));
    if (found) return found;
  }
  return null;
}

/** The git URL `claude plugin marketplace add` takes for a settings source, with #ref when the settings pin one. */
export function marketplaceSource(source) {
  if (source?.source === "github" && source.repo) return `https://github.com/${source.repo}.git${source.ref ? `#${source.ref}` : ""}`;
  if (source?.source === "git" && source.url) return `${source.url}${source.ref ? `#${source.ref}` : ""}`;
  return source?.url ?? source?.path ?? null;
}

/**
 * Decides per enabled plugin what to do, from the settings and the installed plugins (`claude plugin list --json`).
 * Returns [{ id, action: "install" | "present" | "duplicate", other? }].
 */
export function planPlugins(settings, installed, project) {
  const same = (a, b) => a && b && a.replace(/[\\/]+$/, "").toLowerCase() === b.replace(/[\\/]+$/, "").toLowerCase();
  const enabled = Object.entries(settings.enabledPlugins ?? {}).filter(([, on]) => on === true).map(([id]) => id);
  return enabled.map((id) => {
    const name = id.split("@")[0];
    if (installed.some((p) => p.id === id && (p.scope === "user" || same(p.projectPath, project)))) return { id, action: "present" };
    const other = installed.find((p) => p.id !== id && p.id.split("@")[0] === name && p.enabled && p.scope === "user");
    return other ? { id, action: "duplicate", other: `${other.id} ${other.version ?? ""}`.trim() } : { id, action: "install" };
  });
}

/** Installs the project's plugins; returns lines to report. Never throws: a missing CLI or network is reported. */
export function installProjectPlugins(project) {
  const claude = findClaude();
  if (!claude) return { ok: false, lines: ["Claude Code CLI not found: open the project in Claude Code and accept the plugins it offers (or run /plugin)."] };
  const settingsFile = join(project, ".claude", "settings.json");
  const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
  const list = run(claude, ["plugin", "list", "--json"], { cwd: project, capture: true, allowFail: true });
  let installed = [];
  try { installed = JSON.parse(list.stdout || "[]"); } catch { installed = []; }
  const lines = [];
  let ok = true;
  const disable = {};
  for (const item of planPlugins(settings, installed, project)) {
    if (item.action === "present") { lines.push(`ok    ${item.id} (already installed)`); continue; }
    if (item.action === "duplicate") {
      disable[item.id] = false;
      lines.push(`skip  ${item.id}: you already have ${item.other}; switched off for this project in .claude/settings.local.json to avoid duplicate skills`);
      continue;
    }
    const install = () => run(claude, ["plugin", "install", item.id, "--scope", "local"], { cwd: project, capture: true, allowFail: true });
    let result = install();
    if (result.status !== 0 || /fail|not found/i.test(result.output)) {
      const marketplace = item.id.split("@")[1];
      const source = marketplaceSource(settings.extraKnownMarketplaces?.[marketplace]?.source);
      if (source) {
        run(claude, ["plugin", "marketplace", "add", source], { cwd: project, capture: true, allowFail: true });
        run(claude, ["plugin", "marketplace", "update", marketplace], { cwd: project, capture: true, allowFail: true });
        result = install();
      }
    }
    if (result.status === 0 && !/fail|not found/i.test(result.output)) lines.push(`ok    ${item.id} (installed)`);
    else { ok = false; lines.push(`MISS  ${item.id}: ${result.output.trim().split(/\r?\n/).pop() ?? "install failed"}`); }
  }
  if (Object.keys(disable).length > 0) {
    const localFile = join(project, ".claude", "settings.local.json");
    const local = existsSync(localFile) ? JSON.parse(readFileSync(localFile, "utf8")) : {};
    local.enabledPlugins = { ...local.enabledPlugins, ...disable };
    writeFileSync(localFile, `${JSON.stringify(local, null, 2)}\n`);
  }
  return { ok, lines };
}
