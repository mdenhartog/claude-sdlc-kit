// Consistency of the kit's documentation with the kit itself: options, commands, guardrails and skills.
// A change that adds a script option, a command or a guardrail without documenting it fails here.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");
const skillsDir = join(root, "plugins", "sdlc", "skills");
const skillNames = readdirSync(skillsDir).filter((d) => existsSync(join(skillsDir, d, "SKILL.md")));
const { createProject, scripts } = await import(pathToFileURL(join(root, "docs", "manual", "scripts.mjs")).href);

/** The option names a script passes to parseArgs. */
function parseArgsOptions(source) {
  const start = source.indexOf("parseArgs({");
  if (start < 0) return null;
  const block = source.slice(start, source.indexOf("\n});", start) > 0 ? source.indexOf("\n});", start) : start + 1500);
  return [...block.matchAll(/(?:^|[\s,{])["']?([A-Za-z][\w-]*)["']?\s*:\s*\{\s*type:/g)].map((m) => m[1]);
}

test("every option of every script is documented in the manual's script reference", () => {
  for (const doc of scripts) {
    const source = read(doc.file);
    const options = parseArgsOptions(source);
    if (options === null) continue;
    assert.ok(options.length > 0, `${doc.file}: the option parser found no options`);
    const documented = new Set(doc.options.flatMap(([flag]) => [...flag.matchAll(/--([a-z][\w-]*)/g)].map((m) => m[1])));
    for (const option of options.filter((o) => o !== "help")) {
      assert.ok(documented.has(option), `${doc.file}: option --${option} is not documented in docs/manual/scripts.mjs`);
    }
    for (const flag of documented) {
      if (flag === "help") continue;
      assert.ok(options.includes(flag), `${doc.file}: documented option --${flag} does not exist in the script`);
    }
  }
});

test("every script in scripts/ has an entry in the script reference", () => {
  const documented = new Set(scripts.map((s) => s.file));
  for (const file of readdirSync(join(root, "scripts")).filter((f) => f.endsWith(".mjs"))) {
    assert.ok(documented.has(`scripts/${file}`), `scripts/${file} is missing from docs/manual/scripts.mjs`);
  }
  for (const file of readdirSync(join(root, "templates", "project", "scripts")).filter((f) => f.endsWith(".mjs"))) {
    assert.ok(documented.has(`templates/project/scripts/${file}`), `templates/project/scripts/${file} is missing from docs/manual/scripts.mjs`);
  }
});

test("new-project options are in the 'Create a project' section and in the README", () => {
  const options = parseArgsOptions(read("scripts", "new-project.mjs")).filter((o) => o !== "help");
  assert.ok(options.length >= 10 && options.includes("platform"), "the option parser finds new-project's options");
  const documented = createProject.options.map(([flag]) => flag).join(" ");
  const readme = read("README.md");
  for (const option of options) {
    assert.match(documented, new RegExp(`--${option}\\b`), `--${option} missing in createProject.options`);
    if (["agents", "platform", "channels", "gxp", "mobile"].includes(option)) assert.match(readme, new RegExp(`--${option}\\b`), `--${option} missing in README.md`);
  }
});

test("every /sdlc:<name> mentioned in the docs, skills and agents is a real skill", () => {
  const files = [
    "README.md", "CLAUDE.md", "docs/GETTING-STARTED.md", "docs/GETTING-STARTED-AGENTS.md", "docs/manual/guides.mjs", "docs/manual/guides-platform.mjs",
    "docs/manual/scripts.mjs", "templates/project/CLAUDE.md", "templates/project/docs/intent/README.md",
    ...skillNames.filter((n) => !["archify", "graphify", "blackbox-pentest"].includes(n)).map((n) => `plugins/sdlc/skills/${n}/SKILL.md`),
    ...readdirSync(join(root, "plugins", "sdlc", "agents")).map((f) => `plugins/sdlc/agents/${f}`),
  ].filter((f) => existsSync(join(root, f)));
  const known = new Set(skillNames);
  const problems = [];
  for (const file of files) {
    for (const [, name] of read(file).matchAll(/\/sdlc:([a-z][a-z0-9-]*)/g)) if (!known.has(name)) problems.push(`${file}: /sdlc:${name}`);
  }
  assert.deepEqual([...new Set(problems)], []);
});

test("every skill has a frontmatter name that equals its folder and a description", () => {
  for (const dir of skillNames) {
    const text = read("plugins", "sdlc", "skills", dir, "SKILL.md");
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
    const vendored = existsSync(join(skillsDir, dir, "NOTICE.md")); // vendored skills keep their upstream name
    if (!vendored) assert.match(front, new RegExp(`^name:\\s*["']?${dir}["']?\\s*$`, "m"), `${dir}: frontmatter name must equal the folder`);
    assert.match(front, /^description:/m, `${dir}: description missing`);
  }
  assert.ok(!existsSync(join(root, "plugins", "sdlc", "commands")), "commands/ is gone: every command is a skill now");
});

test("the guardrail catalog, the dependency map and the stack file match the guardrail skills", () => {
  const catalog = read("plugins", "sdlc", "guardrails", "catalog.md");
  const rows = catalog.split("\n").filter((l) => l.startsWith("| guardrail-"));
  const listed = new Set(rows.flatMap((l) => l.split("|")[1].split("/").map((s) => s.trim()).filter((s) => /^guardrail-[a-z0-9-]+$/.test(s))));
  const pseudo = new Set(["guardrail-keycloak", "guardrail-okta"]); // examples of guardrails created per identity provider
  for (const name of listed) if (!pseudo.has(name)) assert.ok(skillNames.includes(name), `${name} is in the catalog but has no skill`);
  for (const name of skillNames.filter((n) => n.startsWith("guardrail-") && n !== "guardrail-author")) assert.ok(listed.has(name), `${name} is missing from the catalog`);
  const deps = JSON.parse(read("plugins", "sdlc", "guardrails", "deps-map.json")).covered;
  for (const [pkg, guardrails] of Object.entries(deps)) {
    for (const guardrail of [guardrails].flat().filter(Boolean)) assert.ok(skillNames.includes(guardrail), `deps-map: ${pkg} -> ${guardrail} does not exist`);
  }
  const stack = JSON.parse(read("plugins", "sdlc", "guardrails", "stack.json"));
  for (const entry of [...stack.packages, ...stack.watch]) assert.ok(skillNames.includes(entry.guardrail), `stack.json: ${entry.name} -> ${entry.guardrail} does not exist`);
});

test("the plugin version is semver and the manual guides have steps", async () => {
  assert.match(JSON.parse(read("plugins", "sdlc", ".claude-plugin", "plugin.json")).version, /^\d+\.\d+\.\d+$/);
  const { guides } = await import(pathToFileURL(join(root, "docs", "manual", "guides.mjs")).href);
  assert.equal(new Set(guides.map((g) => g.id)).size, guides.length, "guide ids are unique");
  for (const guide of guides) assert.ok(guide.steps.length >= 3, `${guide.id} has steps`);
});
