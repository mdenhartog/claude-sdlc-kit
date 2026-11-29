// Upgrading a generated project to the current kit (used by scripts/upgrade-project.mjs and scripts/new-project.mjs).
// What is kept current is listed in templates/upgrade-manifest.json; everything else in the project is the project's own.
//   - managed files are replaced only when the project still has the text the kit wrote (hash recorded in
//     .sdlc/kit-files.json, else the file in the scaffold commit); a changed file is kept and the kit version
//     is written to .sdlc/upgrade/<version>/<path> to merge by hand;
//   - .gitignore, package.json scripts, .claude/settings.json and CLAUDE.md are merged, never replaced;
//   - .sdlc/project.json gets the new kitVersion;
//   - a plan in one file (docs/plans/<feature>.md) is split into a folder docs/plans/<feature>/ with index.md and one file per unit.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { kitRepoOf } from "./kit.mjs";
import { splitPlan } from "./plan-split.mjs";

const norm = (text) => String(text).replace(/\r\n/g, "\n");
const sha = (text) => createHash("sha256").update(norm(text)).digest("hex");
const readText = (file) => norm(readFileSync(file, "utf8"));
const posix = (p) => p.split("\\").join("/");

function walk(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(posix(full.slice(base.length + 1)));
  }
  return out;
}

function globToRegex(glob) {
  const body = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\//g, "\u0001").replace(/\*\*/g, "\u0002").replace(/\*/g, "[^/]*")
    .replace(/\u0001/g, "(?:.*/)?").replace(/\u0002/g, ".*");
  return new RegExp(`^${body}$`);
}

export function loadManifest(kitRoot) {
  return JSON.parse(readFileSync(join(kitRoot, "templates", "upgrade-manifest.json"), "utf8"));
}

export function kitVersionOf(kitRoot) {
  return JSON.parse(readFileSync(join(kitRoot, "plugins", "sdlc", ".claude-plugin", "plugin.json"), "utf8")).version;
}

/** The managed files: [{ path, source, addMissing }]; `has(requires)` says whether the project has a group's required path. */
export function managedFiles(kitRoot, manifest, has) {
  const files = [];
  for (const group of manifest.groups) {
    if (group.requires && !has(group.requires)) continue;
    const root = join(kitRoot, group.root);
    if (!existsSync(root)) continue;
    const include = group.include.map(globToRegex);
    const exclude = (group.exclude ?? []).map(globToRegex);
    for (const path of walk(root)) {
      if (include.some((re) => re.test(path)) && !exclude.some((re) => re.test(path)) && !files.some((f) => f.path === path)) {
        files.push({ path, source: join(root, path), addMissing: group.addMissing !== false });
      }
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

function git(project, args) {
  const r = spawnSync("git", args, { cwd: project, encoding: "utf8" });
  return r.status === 0 ? r.stdout : null;
}

/** The text of a file in the scaffold commit (the commit that first added .sdlc/project.json), or null. */
function scaffoldReader(project) {
  const first = git(project, ["log", "--diff-filter=A", "--format=%H", "--reverse", "--", ".sdlc/project.json"])?.split("\n").find(Boolean);
  return (path) => (first ? git(project, ["show", `${first}:${path}`]) : null);
}

const recordedFile = (project) => join(project, ".sdlc", "kit-files.json");
function readRecorded(project) {
  try {
    return JSON.parse(readFileSync(recordedFile(project), "utf8"));
  } catch {
    return { kitVersion: "", files: {} };
  }
}

// CLAUDE.md is the project's own file: only exact, known sentences are replaced; anything else becomes a manual note.
const RULE_5 = "5. Never commit on `main`. One feature branch and one pull request per feature (`node scripts/feature.mjs start <feature>`); each unit in its own local worktree (`feature.mjs unit U-<feature>-<nn>`, branch `unit/INT-nnn/<feature>/<nn>`) that lands in the feature branch (`feature.mjs land`): no pull request, push or CI per unit; a red CI run becomes repair rounds per unit (`node scripts/ci-triage.mjs`) pushed together (`git-workflow`). Every commit has `Refs: INT-nnn` and `Unit: U-<feature>-<nn>` trailers, so `docs/STATUS.md` shows what is being built.";
export const CLAUDE_MD_MIGRATIONS = [
  {
    id: "status-branch-rule",
    find: "5. Never commit on `main`; one worktree per unit (`git-workflow`).",
    replace: RULE_5,
    done: "`Unit: U-<feature>-<nn>`",
  },
  {
    // kit 0.5 and 0.6: a branch (and a pull request, so a CI run) per unit
    id: "feature-branch-rule",
    find: "5. Never commit on `main`; one worktree per unit (`git-workflow`). Branch `feat/INT-nnn/<feature>/<nn>`; every commit has `Refs: INT-nnn` and `Unit: U-<feature>-<nn>` trailers, so `docs/STATUS.md` shows what is being built.",
    replace: RULE_5,
    done: "scripts/feature.mjs",
  },
  {
    id: "status-command",
    find: "- Check everything: `/sdlc:verify`",
    replace: "- What is being built now (intent → feature → unit): `/sdlc:status`, `node scripts/status.mjs`, page `docs/STATUS.md`\n- Check everything: `/sdlc:verify`",
    done: "/sdlc:status",
  },
];

function mergeGitignore(kitRoot, project, version) {
  const file = join(project, ".gitignore");
  const template = readText(join(kitRoot, "templates", "project", ".gitignore")).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const before = existsSync(file) ? readText(file) : "";
  const have = new Set(before.split("\n").map((l) => l.trim()));
  const missing = template.filter((l) => !have.has(l));
  if (missing.length === 0) return null;
  const after = `${before}${before && !before.endsWith("\n") ? "\n" : ""}${before ? "\n" : ""}# claude-sdlc-kit ${version}\n${missing.join("\n")}\n`;
  return { path: ".gitignore", before, after, summary: `adds ${missing.join(", ")}` };
}

function mergePackageScripts(kitRoot, project) {
  const file = join(project, "package.json");
  if (!existsSync(file)) return null;
  const before = readText(file);
  const pkg = JSON.parse(before);
  const template = JSON.parse(readText(join(kitRoot, "templates", "project", "package.json")));
  const missing = Object.entries(template.scripts).filter(([name]) => !(pkg.scripts ?? {})[name]);
  if (missing.length === 0) return null;
  pkg.scripts = { ...pkg.scripts, ...Object.fromEntries(missing) };
  const indent = /^\{\n( +)"/.exec(before)?.[1].length ?? 2;
  return { path: "package.json", before, after: `${JSON.stringify(pkg, null, indent)}\n`, summary: `adds scripts ${missing.map(([n]) => n).join(", ")}` };
}

function mergeSettings(kitRoot, project) {
  const file = join(project, ".claude", "settings.json");
  if (!existsSync(file)) return null;
  const before = readText(file);
  const settings = JSON.parse(before);
  const added = [];
  // The marketplace is the kit's own repository; a project scaffolded without a known owner has OWNER/... there.
  const current = settings.extraKnownMarketplaces?.["claude-sdlc-kit"]?.source;
  const kitRepo = current?.repo && !current.repo.startsWith("OWNER/") ? current.repo : kitRepoOf(kitRoot);
  if (current?.repo?.startsWith("OWNER/")) { current.repo = kitRepo; added.push(`marketplace repo ${kitRepo}`); }
  const template = JSON.parse(readText(join(kitRoot, "templates", "project", ".claude", "settings.json")).replaceAll("{{KIT_REPO}}", kitRepo).replaceAll("{{EXPO_ENABLED}}", "false"));
  for (const section of ["extraKnownMarketplaces", "enabledPlugins"]) {
    settings[section] ??= {};
    for (const [key, value] of Object.entries(template[section] ?? {})) if (!(key in settings[section])) { settings[section][key] = value; added.push(key); }
  }
  settings.permissions ??= {};
  settings.permissions.deny ??= [];
  for (const rule of template.permissions?.deny ?? []) if (!settings.permissions.deny.includes(rule)) { settings.permissions.deny.push(rule); added.push(rule); }
  if (added.length === 0) return null;
  return { path: ".claude/settings.json", before, after: `${JSON.stringify(settings, null, 2)}\n`, summary: `adds ${added.join(", ")}` };
}

function mergeClaudeMd(project) {
  const file = join(project, "CLAUDE.md");
  if (!existsSync(file)) return { merge: null, notes: [] };
  const before = readText(file);
  let after = before;
  const notes = [];
  const applied = [];
  for (const m of CLAUDE_MD_MIGRATIONS) {
    if (after.includes(m.done)) continue;
    if (after.includes(m.find)) { after = after.replace(m.find, () => m.replace); applied.push(m.id); }
    else notes.push(`CLAUDE.md: add by hand (${m.id}): ${m.replace.split("\n")[0]}`);
  }
  return { merge: after === before ? null : { path: "CLAUDE.md", before, after, summary: `updates ${applied.join(", ")}` }, notes };
}

function projectJson(project, version) {
  const file = join(project, ".sdlc", "project.json");
  const before = readText(file);
  const data = JSON.parse(before);
  if (data.kitVersion === version) return null;
  return { path: ".sdlc/project.json", before, after: `${JSON.stringify({ ...data, kitVersion: version }, null, 2)}\n`, summary: `kitVersion ${data.kitVersion ?? "unknown"} → ${version}` };
}

/** Plans in the older layout (one file per feature) that become a folder with an index and a file per unit. */
function planSplits(project) {
  const dir = join(project, "docs", "plans");
  if (!existsSync(dir)) return [];
  const splits = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/.md$/.test(entry.name) || /^readme.md$/i.test(entry.name)) continue;
    const name = entry.name.replace(/.md$/, "");
    const split = splitPlan(readText(join(dir, entry.name)), name, { specExists: existsSync(join(project, "docs", "specs", `${name}.md`)) });
    if (!split) continue;
    const folder = `docs/plans/${split.feature}`;
    if (existsSync(join(project, folder))) continue; // never overwrite a folder that is already there
    splits.push({ from: `docs/plans/${entry.name}`, folder, units: split.units, files: split.files.map((x) => ({ path: `${folder}/${x.path}`, text: x.text })) });
  }
  return splits;
}

/**
 * Features in progress with unit branches of kit ≤ 0.6 (feat|fix/<INT-nnn>/<feature>/<nn>: a pull request and a
 * CI run per unit). The upgrade does not touch branches; restarting the build moves them (feature.mjs start).
 */
export function legacyUnitNotes(project) {
  const refs = (git(project, ["for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/remotes/origin"]) ?? "").split("\n").filter(Boolean);
  const done = new Set([...(git(project, ["log", "--format=%B"]) ?? "").matchAll(/^Unit:\s*(U-[a-z0-9-]+-\d+)\s*$/gm)].map((m) => m[1]));
  const byFeature = new Map();
  for (const ref of refs) {
    const m = /^(?:origin\/)?(?:feat|fix)\/(INT-\d+)\/([a-z0-9][a-z0-9-]*)\/(\d+)$/.exec(ref);
    if (!m || done.has(`U-${m[2]}-${m[3]}`)) continue;
    if (!byFeature.has(m[2])) byFeature.set(m[2], new Set());
    byFeature.get(m[2]).add(ref.replace(/^origin\//, ""));
  }
  return [...byFeature].map(([feature, names]) => `feature ${feature} is being built with a branch per unit (${[...names].sort().join(", ")}). After the upgrade restart its build with /sdlc:feature ${feature}: \`node scripts/feature.mjs start ${feature}\` moves these to unit/… branches that land in one feature branch (one pull request, one CI run); the old per-unit pull requests are closed only after you agree (--close-old-prs).`);
}

export function makePlan({ kitRoot, project }) {
  const version = kitVersionOf(kitRoot);
  const manifest = loadManifest(kitRoot);
  const recorded = readRecorded(project).files;
  const baseline = scaffoldReader(project);
  const files = [];
  for (const f of managedFiles(kitRoot, manifest, (p) => existsSync(join(project, p)))) {
    const dest = join(project, f.path);
    if (!existsSync(dest)) { if (f.addMissing) files.push({ path: f.path, source: f.source, kind: "add" }); continue; }
    const current = sha(readText(dest));
    if (current === sha(readText(f.source))) { files.push({ path: f.path, source: f.source, kind: "current" }); continue; }
    const base = recorded[f.path] ?? (() => { const t = baseline(f.path); return t === null ? null : sha(t); })();
    files.push({ path: f.path, source: f.source, kind: base && current === base ? "update" : "keep" });
  }
  const claude = mergeClaudeMd(project);
  const merges = [mergeGitignore(kitRoot, project, version), mergePackageScripts(kitRoot, project), mergeSettings(kitRoot, project), claude.merge, projectJson(project, version)].filter(Boolean);
  return { version, from: JSON.parse(readText(join(project, ".sdlc", "project.json"))).kitVersion ?? "unknown", files, merges, splits: planSplits(project), notes: [...claude.notes, ...legacyUnitNotes(project)] };
}

function writeEnsured(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, "utf8");
}

export function applyPlan(plan, { project }) {
  const result = { added: [], updated: [], kept: [], merged: [], split: [] };
  const recorded = readRecorded(project);
  for (const f of plan.files) {
    if (f.kind === "add" || f.kind === "update") {
      writeEnsured(join(project, f.path), readText(f.source));
      (f.kind === "add" ? result.added : result.updated).push(f.path);
    } else if (f.kind === "keep") {
      writeEnsured(join(project, ".sdlc", "upgrade", plan.version, f.path), readText(f.source));
      result.kept.push(f.path);
    }
    if (f.kind !== "keep") recorded.files[f.path] = sha(readText(f.source));
  }
  for (const m of plan.merges) { writeEnsured(join(project, m.path), m.after); result.merged.push(m.path); }
  for (const sp of plan.splits ?? []) {
    for (const file of sp.files) writeEnsured(join(project, file.path), file.text);
    rmSync(join(project, sp.from));
    result.split.push(sp.from);
  }
  writeEnsured(recordedFile(project), `${JSON.stringify({ kitVersion: plan.version, files: Object.fromEntries(Object.entries(recorded.files).sort()) }, null, 2)}\n`);
  return result;
}

/** For a new project: remember the text of every managed file, so a later upgrade can tell local changes from the kit's own text. */
export function recordKitFiles({ kitRoot, project }) {
  const files = {};
  for (const f of managedFiles(kitRoot, loadManifest(kitRoot), (p) => existsSync(join(project, p)))) {
    const dest = join(project, f.path);
    if (existsSync(dest) && statSync(dest).isFile()) files[f.path] = sha(readText(dest));
  }
  writeEnsured(recordedFile(project), `${JSON.stringify({ kitVersion: kitVersionOf(kitRoot), files }, null, 2)}\n`);
}

/**
 * The Git hooks (pre-commit, commit-msg, pre-push) the project installed itself, not through pre-commit: e.g. a
 * project script that runs its checks with node. `pre-commit install` would move them aside as `<hook>.legacy`
 * and chain them through a shebang it cannot always start (`/bin/sh` on Windows), so the upgrade leaves them alone.
 */
export function ownHooks(project) {
  const r = spawnSync("git", ["rev-parse", "--git-path", "hooks"], { cwd: project, encoding: "utf8" });
  if (r.status !== 0) return [];
  const dir = resolve(project, r.stdout.trim()); // honours core.hooksPath and worktrees
  return ["pre-commit", "commit-msg", "pre-push"].filter((hook) => {
    const file = join(dir, hook);
    return existsSync(file) && !readFileSync(file, "utf8").includes("File generated by pre-commit");
  });
}

/** Compares two x.y.z versions: negative when a < b. */
export function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
