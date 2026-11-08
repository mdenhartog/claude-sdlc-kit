// Commands are skills you start yourself: the list in the manual, the frontmatter and the text of agents must agree.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillsDir = join(root, "plugins", "sdlc", "skills");
const skillNames = readdirSync(skillsDir).filter((d) => existsSync(join(skillsDir, d, "SKILL.md")));
const { commandSkills } = await import(pathToFileURL(join(root, "docs", "manual", "scripts.mjs")).href);
const frontmatterOf = (dir) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(skillsDir, dir, "SKILL.md"), "utf8"))?.[1] ?? "";

test("every skill that looks like a command is listed, and every listed command is a skill", () => {
  const looksLikeCommand = skillNames.filter((dir) => /^(?:disable-model-invocation: true|argument-hint:)/m.test(frontmatterOf(dir)));
  for (const dir of looksLikeCommand) assert.ok(commandSkills.includes(dir), `${dir} has an argument-hint or is user-only but is not in commandSkills (docs/manual/scripts.mjs)`);
  for (const dir of commandSkills) assert.ok(skillNames.includes(dir), `${dir} is in commandSkills but is not a skill`);
  assert.equal(new Set(commandSkills).size, commandSkills.length);
});

test("only release, aws and setup are user-only; everything else Claude may run when a flow says so", () => {
  const userOnly = skillNames.filter((dir) => /^disable-model-invocation: true$/m.test(frontmatterOf(dir)));
  assert.deepEqual(userOnly.sort(), ["aws", "release", "setup"]);
});

test("agents never tell Claude to run a user-only command themselves", () => {
  const agents = readdirSync(join(root, "plugins", "sdlc", "agents")).map((f) => readFileSync(join(root, "plugins", "sdlc", "agents", f), "utf8")).join("\n");
  for (const name of ["aws", "release", "setup"]) {
    assert.doesNotMatch(agents, new RegExp(`(?:run|use|call|invoke)s? \`?/sdlc:${name}\\b`, "i"), `an agent tells Claude to run the user-only /sdlc:${name}`);
  }
});

test("a command skill that Claude can run has a description that says when to use it", () => {
  for (const dir of commandSkills) {
    const front = frontmatterOf(dir);
    assert.match(front, /^description:\s*\S+/m, `${dir} has a description`);
    assert.ok(readFileSync(join(skillsDir, dir, "SKILL.md"), "utf8").split("\n").length > 6, `${dir} has instructions`);
  }
});
