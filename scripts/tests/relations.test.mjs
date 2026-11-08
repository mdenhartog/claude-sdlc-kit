// The relations inside the plugin: agents, the skills and agents that skills name, and the model tiers.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const plugin = join(root, "plugins", "sdlc");
const skillsDir = join(plugin, "skills");
const agentsDir = join(plugin, "agents");
const skillNames = readdirSync(skillsDir).filter((d) => existsSync(join(skillsDir, d, "SKILL.md")));
const agentFiles = readdirSync(agentsDir).filter((f) => f.endsWith(".md"));
const agentNames = agentFiles.map((f) => f.replace(/\.md$/, ""));
const front = (text) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
const field = (text, key) => new RegExp(`^${key}:\\s*(.+)$`, "m").exec(front(text))?.[1]?.trim().replace(/^["']|["']$/g, "");
const TOOLS = new Set(["Read", "Grep", "Glob", "Bash", "Edit", "Write", "Skill", "Task", "WebFetch", "WebSearch", "NotebookEdit", "TodoWrite"]);

test("every agent has a name equal to its file, a description, a known model and known tools", () => {
  for (const file of agentFiles) {
    const text = readFileSync(join(agentsDir, file), "utf8");
    const name = file.replace(/\.md$/, "");
    assert.equal(field(text, "name"), name, `${file}: name`);
    assert.ok(front(text).includes("description:"), `${file}: description`);
    assert.match(field(text, "model") ?? "", /^(haiku|sonnet|opus)$/, `${file}: model must be haiku, sonnet or opus`);
    const tools = JSON.parse(field(text, "tools") ?? "[]");
    assert.ok(tools.length > 0, `${file}: tools`);
    for (const tool of tools) assert.ok(TOOLS.has(tool), `${file}: unknown tool ${tool}`);
  }
});

test("the tiers in model-routing match the model of every agent", () => {
  const routing = readFileSync(join(skillsDir, "model-routing", "SKILL.md"), "utf8");
  const sentence = routing.split("\n").find((l) => l.includes("carry their tier in their frontmatter")) ?? "";
  const claimed = new Map([["backend-dev", "sonnet"], ["frontend-dev", "sonnet"], ["mobile-dev", "sonnet"], ["platform-engineer", "sonnet"]]); // "builders"
  for (const group of sentence.split(";")) {
    const [names, tier] = group.split("=").map((part) => part.trim());
    if (!/^(haiku|sonnet|opus)\b/.test(tier ?? "")) continue;
    for (const raw of names.split(",")) {
      const name = raw.replace(/^.*:/, "").replace(/`/g, "").trim();
      if (name && name !== "builders") claimed.set(name, tier.match(/^(haiku|sonnet|opus)/)[1]);
    }
  }
  for (const [name, tier] of claimed) {
    assert.ok(agentNames.includes(name), `model-routing names the agent ${name} but it does not exist`);
    assert.equal(field(readFileSync(join(agentsDir, `${name}.md`), "utf8"), "model"), tier, `${name} should be on ${tier}`);
  }
  for (const name of agentNames) assert.ok(claimed.has(name), `model-routing does not state the tier of the agent ${name}`);
});

test("reviewers never get write tools; builders and the bug agent may", () => {
  const readOnly = ["code-reviewer", "red-team", "security-architect", "architect", "ux-critic", "qa-strategist", "product-owner", "moderator", "validation-lead", "scout"];
  for (const name of readOnly) {
    const tools = JSON.parse(field(readFileSync(join(agentsDir, `${name}.md`), "utf8"), "tools") ?? "[]");
    for (const forbidden of ["Edit", "Write"]) assert.ok(!tools.includes(forbidden), `${name} must not have ${forbidden}`);
  }
  for (const name of ["backend-dev", "frontend-dev", "mobile-dev", "bug-agent"]) {
    const tools = JSON.parse(field(readFileSync(join(agentsDir, `${name}.md`), "utf8"), "tools") ?? "[]");
    assert.ok(tools.includes("Edit") && tools.includes("Write"), `${name} builds code`);
  }
});

test("every agent and skill named as 'agent `x`' or 'skill `x`' exists", () => {
  const files = [...skillNames.filter((n) => !["archify", "graphify", "blackbox-pentest"].includes(n)).map((n) => join(skillsDir, n, "SKILL.md")), ...agentFiles.map((f) => join(agentsDir, f))];
  const external = new Set(["superpowers", "frontend-design", "monitoring-alerting-expert", "skill-creator"]); // plugins and skills outside this plugin
  const problems = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const [, name] of text.matchAll(/\bagents? `([a-z][a-z0-9-]+)`/g)) if (!agentNames.includes(name)) problems.push(`${file.replace(root, "")}: agent ${name}`);
    for (const [, name] of text.matchAll(/\bskills? `([a-z][a-z0-9:-]+)`/g)) {
      if (name.includes(":") || external.has(name)) continue;
      if (!skillNames.includes(name)) problems.push(`${file.replace(root, "")}: skill ${name}`);
    }
  }
  assert.deepEqual([...new Set(problems)], []);
});

test("every agent is mentioned by at least one skill, command or the README (no orphans)", () => {
  const corpus = [readFileSync(join(root, "README.md"), "utf8"), ...skillNames.map((n) => readFileSync(join(skillsDir, n, "SKILL.md"), "utf8")), ...agentFiles.map((f) => readFileSync(join(agentsDir, f), "utf8"))].join("\n");
  for (const name of agentNames) assert.ok(new RegExp(`\`${name}\``).test(corpus.replace(readFileSync(join(agentsDir, `${name}.md`), "utf8"), "")), `agent ${name} is not mentioned anywhere`);
});
