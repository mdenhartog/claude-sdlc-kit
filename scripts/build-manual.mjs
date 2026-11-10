// Generates docs/manual/index.html from the kit itself: the frontmatter of every skill, agent and
// command, the tables in the guardrail catalog, sdlc-flow, decision-gate and gamp5-validation, and
// the hand-written content in docs/manual/guides.mjs. Run after any change: node scripts/build-manual.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { markdownToHtml } from "./lib/markdown.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = path.join(ROOT, "plugins", "sdlc");
const MANUAL = path.join(ROOT, "docs", "manual");
const read = (...parts) => readFileSync(path.join(...parts), "utf8");

const PROCESS_SKILLS = [
  "sdlc-flow", "architecture", "spec-decomposition", "threat-model", "secure-by-design", "rebuild-not-patch", "cleanup-gate",
  "adversarial-review", "decision-gate", "identity-architecture", "mobile-target", "api-integration",
  "clickable-prototype", "gamp5-validation", "project-setup", "control-room", "production-signals", "bug-loop", "agent-platform", "stack-upgrade", "intent", "app-memory", "design-tokens-bridge", "git-workflow", "guardrail-author",
];

function unquote(value) {
  const v = value.trim();
  if (v.startsWith("[")) {
    try { return JSON.parse(v); } catch { return v; }
  }
  return v.replace(/^"(.*)"$/s, "$1").replace(/^'(.*)'$/s, "$1");
}

/** Minimal YAML frontmatter reader for the kit's own files: scalars, folded blocks and lists. */
export function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return {};
  const out = {};
  let key = null;
  let mode = null;
  let buffer = [];
  const flush = () => {
    if (key) out[key] = mode === "block" ? buffer.join(" ").replace(/\s+/g, " ").trim() : buffer;
    key = null; mode = null; buffer = [];
  };
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) {
      flush();
      const [, k, v] = kv;
      if ([">", "|", ">-", "|-"].includes(v)) { key = k; mode = "block"; }
      else if (v === "") { key = k; mode = "list"; }
      else out[k] = unquote(v);
      continue;
    }
    if (key && mode === "block") buffer.push(line.trim());
    else if (key && mode === "list" && /^\s*-\s+/.test(line)) buffer.push(unquote(line.replace(/^\s*-\s+/, "")));
  }
  flush();
  return out;
}

const body = (text) => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();

/** Rows of the first Markdown table whose header row starts with `firstHeader`. */
export function table(text, firstHeader) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim().startsWith(`| ${firstHeader}`));
  if (start < 0) throw new Error(`table "${firstHeader}" not found`);
  const rows = [];
  for (const line of lines.slice(start)) {
    if (!line.trim().startsWith("|")) break;
    rows.push(line.trim().replace(/\\\|/g, "\u0000").split("|").slice(1, -1).map((c) => c.trim().replace(/\u0000/g, "|")));
  }
  const [header, , ...data] = rows;
  return data.map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""])));
}

// Skills and commands are the same thing in Claude Code. The skills you start yourself with /sdlc:<name> are listed in
// docs/manual/scripts.mjs (commandSkills); a test keeps that list complete. A skill can be both (control-room, intent).
const skillFiles = readdirSync(path.join(PLUGIN, "skills")).filter((d) => existsSync(path.join(PLUGIN, "skills", d, "SKILL.md"))).map((dir) => {
  const text = read(PLUGIN, "skills", dir, "SKILL.md");
  return { dir, text, fm: frontmatter(text) };
});
const { commandSkills } = await import(pathToFileURL(path.join(MANUAL, "scripts.mjs")).href);
const isCommand = (dir) => commandSkills.includes(dir);
// A command skill is listed under Commands; it is also a skill when it is part of the process (control-room, intent).
const skills = skillFiles.filter((s) => !isCommand(s.dir) || PROCESS_SKILLS.includes(s.dir)).map(({ dir, fm }) => {
  const kind = PROCESS_SKILLS.includes(dir) ? "process" : dir.startsWith("guardrail-") ? "guardrail" : "supporting";
  return { name: String(fm.name ?? dir), dir, kind, description: String(fm.description ?? "") };
});

const agents = readdirSync(path.join(PLUGIN, "agents")).filter((f) => f.endsWith(".md")).map((file) => {
  const text = read(PLUGIN, "agents", file);
  const fm = frontmatter(text);
  return { name: String(fm.name), description: String(fm.description ?? ""), model: String(fm.model ?? ""), tools: Array.isArray(fm.tools) ? fm.tools : [], body: body(text) };
});

/** The part of a command skill that tells the user what the command does: the "Modes" section when there is one. */
function commandBody(text) {
  const content = body(text);
  const start = content.indexOf("## Modes (");
  if (start < 0) return content;
  const next = content.indexOf("\n## ", start + 5);
  return content.slice(start, next < 0 ? undefined : next).trim();
}
const commands = skillFiles.filter((s) => isCommand(s.dir)).map(({ dir, text, fm }) => ({
  name: `/sdlc:${dir}`, description: String(fm.description ?? ""), argumentHint: String(fm["argument-hint"] ?? ""), body: commandBody(text),
})).sort((x, y) => x.name.localeCompare(y.name));

const flow = read(PLUGIN, "skills", "sdlc-flow", "SKILL.md");
const gamp = read(PLUGIN, "skills", "gamp5-validation", "SKILL.md");
const guides = await import(pathToFileURL(path.join(MANUAL, "guides.mjs")).href);
const scriptDocs = await import(pathToFileURL(path.join(MANUAL, "scripts.mjs")).href);
let commit = "";
try { commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch { /* not a git checkout */ }

const data = {
  version: JSON.parse(read(PLUGIN, ".claude-plugin", "plugin.json")).version,
  commit,
  generatedAt: new Date().toISOString().slice(0, 10),
  skills, agents, commands,
  guardrails: table(read(PLUGIN, "guardrails", "catalog.md"), "Guardrail"),
  phases: table(flow, "#"),
  gstack: table(flow, "Phase | gstack skill"),
  decisions: table(read(PLUGIN, "skills", "decision-gate", "SKILL.md"), "Area"),
  gampPhases: table(gamp, "SDLC phase"),
  setupSituations: table(read(PLUGIN, "skills", "project-setup", "SKILL.md"), "Option | What happens next"),
  setupWork: table(read(PLUGIN, "skills", "project-setup", "SKILL.md"), "Option | Specs"),
  setupData: table(read(PLUGIN, "skills", "project-setup", "SKILL.md"), "Need"),
  setupRouting: table(read(PLUGIN, "skills", "project-setup", "SKILL.md"), "Action"),
  setupQuestions: table(read(PLUGIN, "skills", "project-setup", "SKILL.md"), "# | Question"),
  principles: guides.principles, guides: guides.guides, finder: guides.finder,
  firstApp: markdownToHtml(read(ROOT, "docs", "GETTING-STARTED.md"), { dropTitle: true }),
  firstAgent: markdownToHtml(read(ROOT, "docs", "GETTING-STARTED-AGENTS.md"), { dropTitle: true }),
  createProject: scriptDocs.createProject, scripts: scriptDocs.scripts,
  troubleshooting: guides.troubleshooting, faq: guides.faq, externalTools: guides.externalTools,
};

// Drill-down diagrams: every phase of sdlc-flow opens exactly one detail diagram (archify specs in
// docs/manual/diagrams/flow-<id>.workflow.json, rendered with `archify deliver`).
const FLOW_DIAGRAMS = [
  { id: "spec", title: "Intent and spec", phases: ["0", "1"] },
  { id: "threat", title: "Threat model and round table", phases: ["2"] },
  { id: "design", title: "Design and prototype", phases: ["3", "3a"] },
  { id: "build", title: "Units, TDD and red vs blue", phases: ["4", "5", "6"] },
  { id: "ship", title: "Verify, PR and release", phases: ["7", "8", "9"] },
  { id: "learn", title: "Production signals", phases: ["10"] },
];
for (const phase of data.phases) {
  const owners = FLOW_DIAGRAMS.filter((d) => d.phases.includes(phase["#"]));
  if (owners.length !== 1) throw new Error(`phase ${phase["#"]} must have exactly one detail diagram (has ${owners.length})`);
}
for (const d of FLOW_DIAGRAMS) {
  for (const ext of [".workflow.json", ".html"]) {
    if (!existsSync(path.join(MANUAL, "diagrams", `flow-${d.id}${ext}`))) throw new Error(`missing docs/manual/diagrams/flow-${d.id}${ext}`);
  }
}
/** The readable step list of a workflow diagram: the main path in order, with who does each step, plus the side paths. */
function flowSteps(file) {
  const spec = JSON.parse(read(MANUAL, "diagrams", file));
  const lane = Object.fromEntries(spec.lanes.map((l) => [l.id, l.label]));
  const node = Object.fromEntries(spec.nodes.map((n) => [n.id, n]));
  const label = (id) => node[id]?.label ?? id;
  return {
    title: spec.meta.title,
    steps: spec.mainPath.map((id) => ({ label: label(id), detail: [node[id].sublabel, node[id].tag].filter(Boolean).join(" · "), actor: lane[node[id].lane] ?? "" })),
    side: spec.edges.filter((e) => e.role && e.role !== "main").map((e) => ({ from: label(e.from), to: label(e.to), label: e.label ?? "", kind: e.role })),
    notes: (spec.cards ?? []).map((c) => ({ title: c.title, items: c.items })),
  };
}
data.flowDiagrams = FLOW_DIAGRAMS.map((d) => ({ ...d, ...flowSteps(`flow-${d.id}.workflow.json`) }));
data.overviewFlow = flowSteps("sdlc-flow.workflow.json");

const json = JSON.stringify(data).replace(/</g, "\\u003c");
const html = read(MANUAL, "template.html").replace("/*__MANUAL_DATA__*/null", json);
writeFileSync(path.join(MANUAL, "index.html"), html);
console.log(`docs/manual/index.html: ${skills.length} skills, ${agents.length} agents, ${commands.length} commands, ${data.guardrails.length} guardrails, ${data.phases.length} phases, ${data.decisions.length} decision areas.`);
