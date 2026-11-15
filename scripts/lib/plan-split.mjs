// Splits a plan in the older layout (docs/plans/<feature>.md, every unit a `### U-<feature>-<nn>: <name>` section)
// into the current layout: a folder docs/plans/<feature>/ with index.md (what, when, which units in parallel)
// and one file per unit, so a builder reads only its own unit. Used by scripts/lib/upgrade.mjs.
// Pure functions: the caller reads and writes the files.

const LF = (text) => String(text).replace(/\r\n/g, "\n");

function frontMatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z_-]+):\s*(.*?)\s*$/.exec(line);
    if (kv) data[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { data, body: text.slice(m[0].length) };
}

function fields(lines) {
  const out = { layer: "", dependsOn: [], parallel: false };
  for (const line of lines) {
    const field = /^-\s+([A-Za-z ]+):\s*(.*)$/.exec(line);
    if (!field) continue;
    const key = field[1].trim().toLowerCase();
    if (key === "layer") out.layer = field[2].trim();
    else if (key === "depends on") out.dependsOn = field[2].split(/[,\s]+/).filter((d) => /^U-/.test(d));
    else if (key === "parallel") out.parallel = /^yes/i.test(field[2].trim());
  }
  return out;
}

const trimBlank = (lines) => {
  let a = 0;
  let b = lines.length;
  while (a < b && lines[a].trim() === "") a++;
  while (b > a && lines[b - 1].trim() === "") b--;
  return lines.slice(a, b);
};

const cell = (text) => String(text).replace(/\|/g, "\\|") || "—";

/** Build waves: wave 1 has no dependencies, wave n needs something from wave n-1. A cycle or an unknown dependency never blocks. */
export function buildWaves(units) {
  const wave = new Map();
  const ids = new Set(units.map((u) => u.id));
  const visit = (u, seen) => {
    if (wave.has(u.id)) return wave.get(u.id);
    if (seen.has(u.id)) return 1;
    seen.add(u.id);
    const deps = u.dependsOn.filter((d) => ids.has(d) && d !== u.id).map((d) => visit(units.find((x) => x.id === d), seen));
    const n = 1 + (deps.length ? Math.max(...deps) : 0);
    wave.set(u.id, n);
    return n;
  };
  for (const u of units) visit(u, new Set());
  return wave;
}

/**
 * @param {string} text the flat plan
 * @param {string} name file name without .md (the feature when the front matter has none)
 * @param {{ specExists?: boolean }} [options]
 * @returns {{ feature: string, units: number, files: { path: string, text: string }[] } | null} null when the plan has no unit sections
 */
export function splitPlan(text, name, { specExists = false } = {}) {
  const { data, body } = frontMatter(LF(text));
  const feature = data.feature || name;
  const title = data.title || feature;
  const rest = [];
  const units = [];
  let current = null;
  let firstH1Seen = false;
  for (const line of body.split("\n")) {
    const head = /^###\s+(U-[a-z0-9-]+-\d+):\s*(.+?)\s*$/.exec(line);
    if (head) { current = { id: head[1], name: head[2], lines: [] }; units.push(current); continue; }
    if (/^#{1,3}\s/.test(line)) {
      current = null;
      if (/^#\s/.test(line) && !firstH1Seen) { firstH1Seen = true; continue; }
    }
    if (current) current.lines.push(line);
    else rest.push(line);
  }
  if (units.length === 0) return null;

  const meta = [];
  if (data.intent) meta.push(`intent: ${data.intent}`);
  meta.push(`feature: ${feature}`);
  const files = units.map((u) => {
    const lines = trimBlank(u.lines);
    return { path: `${u.id}.md`, text: `---\n${meta.join("\n")}\n---\n\n# ${u.id}: ${u.name}\n\n${lines.join("\n")}\n`, ...u, ...fields(lines) };
  });

  const wave = buildWaves(files);
  const last = Math.max(...wave.values());
  const table = ["| Unit | Name | Layer | Depends on | Parallel | Wave |", "|---|---|---|---|---|---|"];
  for (const u of files) table.push(`| [${u.id}](${u.path}) | ${cell(u.name)} | ${cell(u.layer)} | ${u.dependsOn.length ? u.dependsOn.join(", ") : "—"} | ${u.parallel ? "yes" : "no"} | ${wave.get(u.id)} |`);
  const order = [];
  for (let n = 1; n <= last; n++) {
    const ids = files.filter((u) => wave.get(u.id) === n);
    const par = ids.filter((u) => u.parallel);
    const seq = ids.filter((u) => !u.parallel);
    const parts = [];
    if (par.length) parts.push(`in parallel: ${par.map((u) => u.id).join(", ")}`);
    if (seq.length) parts.push(`one at a time: ${seq.map((u) => u.id).join(", ")}`);
    order.push(`${n}. Wave ${n}${n === 1 ? "" : " (after wave " + (n - 1) + ")"} — ${parts.join("; ")}`);
  }
  const indexMeta = [];
  if (data.intent) indexMeta.push(`intent: ${data.intent}`);
  indexMeta.push(`feature: ${feature}`); // no title here: markdownlint counts a front matter title as a second H1
  if (data.spec) indexMeta.push(`spec: ${data.spec}`);
  else if (specExists) indexMeta.push(`spec: docs/specs/${feature}.md`);
  const extra = trimBlank(rest);
  const index = [
    "---", ...indexMeta, "---", "",
    `# ${title}`, "",
    "Overview of the plan: what is built, in which order and what can run in parallel. A builder reads only its own unit file (linked in the table) plus this index when it needs the dependencies.", "",
    "## Units", "", ...table, "",
    "## Build order", "", ...order, "",
    ...(extra.length ? [...extra, ""] : []),
  ].join("\n");

  return {
    feature,
    units: files.length,
    files: [{ path: "index.md", text: `${index.replace(/\n{3,}/g, "\n\n").trimEnd()}\n` }, ...files.map(({ path, text: t }) => ({ path, text: t }))],
  };
}
