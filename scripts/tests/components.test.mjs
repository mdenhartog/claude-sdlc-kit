import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { INFRA, KINDS, declareDependencies, includeInCompose, nextPort, placeholdersFor, readRegistry, renderTemplate, validateName, writeRegistry } from "../lib/components.mjs";

const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = () => mkdtempSync(join(tmpdir(), "kit-components-"));

test("names must be lowercase kebab-case", () => {
  for (const ok of ["tools", "notes-assistant", "a1b"]) assert.equal(validateName(ok), ok);
  for (const bad of ["", "Tools", "x", "-lead", "trail-", "has space", "../escape", "a".repeat(40), undefined]) assert.throws(() => validateName(bad), /kebab-case/);
});

test("ports are allocated per kind and never twice", () => {
  const registry = { components: [{ port: 8100 }, { port: 8101 }, { port: 8200 }] };
  assert.equal(nextPort(registry, "mcp-server"), 8102);
  assert.equal(nextPort(registry, "agent"), 8201);
  assert.equal(nextPort({ components: [] }, "channel"), 8300);
});

test("the registry round-trips and starts empty", () => {
  const project = tmp();
  try {
    assert.deepEqual(readRegistry(project), { components: [] });
    writeRegistry(project, { components: [{ name: "a" }] });
    assert.deepEqual(readRegistry(project), { components: [{ name: "a" }] });
    assert.ok(readFileSync(join(project, ".sdlc", "components.json"), "utf8").endsWith("\n"));
  } finally { rmSync(project, { recursive: true, force: true }); }
});

test("every kind renders from its template with all placeholders filled and refuses to overwrite", () => {
  for (const [kind, spec] of Object.entries(KINDS)) {
    const target = join(tmp(), "out");
    try {
      renderTemplate({ kitRoot, template: spec.template, target, placeholders: placeholdersFor({ name: "demo-one", projectSlug: "shop", port: 8123, containerPort: spec.containerPort, protocol: "http" }) });
      const files = [];
      const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(dir, e.name)) : files.push(join(dir, e.name))));
      walk(target);
      assert.ok(files.length > 5, `${kind} has files`);
      for (const file of files.filter((f) => /\.(py|toml|yaml|md)$|Dockerfile$/.test(f))) {
        const text = readFileSync(file, "utf8");
        assert.doesNotMatch(text, /\{\{(NAME|NAME_SNAKE|NAME_UPPER|PROJECT_SLUG|PORT|CONTAINER_PORT|PROTOCOL)\}\}/, file);
        assert.ok(!text.includes("\r"), `${file} uses LF`);
        assert.ok(text.endsWith("\n") || text === "", `${file} ends with a newline`);
      }
      assert.throws(() => renderTemplate({ kitRoot, template: spec.template, target, placeholders: {} }), /already exists/);
    } finally { rmSync(dirname(target), { recursive: true, force: true }); }
  }
});

test("infrastructure templates exist and the chart keeps its Helm placeholders", () => {
  for (const spec of Object.values(INFRA)) assert.ok(existsSync(join(kitRoot, "templates", "components", spec.template)));
  const target = join(tmp(), "chart");
  try {
    renderTemplate({ kitRoot, template: "chart", target, placeholders: placeholdersFor({ name: "chart", projectSlug: "shop", port: 0 }) });
    assert.match(readFileSync(join(target, "templates", "component.yaml"), "utf8"), /\{\{ include "component.name" \. \}\}/);
  } finally { rmSync(dirname(target), { recursive: true, force: true }); }
});

test("compose include is added once, in the right place, and skipped without a compose file", () => {
  const project = tmp();
  try {
    assert.equal(includeInCompose(project, "agents/a/compose.yaml"), false);
    writeFileSync(join(project, "compose.yaml"), "# header\nname: shop\n\nservices: {}\n");
    assert.equal(includeInCompose(project, join("agents", "a", "compose.yaml")), true);
    assert.equal(includeInCompose(project, "agents/b/compose.yaml"), true);
    assert.equal(includeInCompose(project, "agents/a/compose.yaml"), false);
    assert.equal(readFileSync(join(project, "compose.yaml"), "utf8"), "# header\nname: shop\ninclude:\n  - agents/b/compose.yaml\n  - agents/a/compose.yaml\n\nservices: {}\n");
  } finally { rmSync(project, { recursive: true, force: true }); }
});

test("the components script of generated projects lists the registry", () => {
  const project = tmp();
  try {
    mkdirSync(join(project, "scripts"), { recursive: true });
    mkdirSync(join(project, "agents", "a"), { recursive: true });
    writeFileSync(join(project, "scripts", "components.mjs"), readFileSync(join(kitRoot, "templates", "project", "scripts", "components.mjs")));
    writeRegistry(project, { components: [{ name: "a", kind: "agent", path: "agents/a" }] });
    const out = readFileSync(join(kitRoot, "templates", "project", "scripts", "components.mjs"), "utf8");
    assert.match(out, /node scripts\/components\.mjs list/);
  } finally { rmSync(project, { recursive: true, force: true }); }
});

test("without uv the packages are declared in pyproject.toml so the next lock resolves them", () => {
  const dir = tmp();
  try {
    const target = join(dir, "agent");
    renderTemplate({ kitRoot, template: "agent", target, placeholders: placeholdersFor({ name: "demo-one", projectSlug: "shop", port: 8200 }) });
    assert.match(readFileSync(join(target, "pyproject.toml"), "utf8"), /^dependencies = \[\]$/m);
    declareDependencies(target, KINDS.agent);
    const text = readFileSync(join(target, "pyproject.toml"), "utf8");
    assert.match(text, /^dependencies = \["bedrock-agentcore\[strands-agents,a2a\]", "strands-agents", "httpx", "uvicorn", "pydantic"\]$/m);
    assert.match(text, /^dev = \["pytest", /m);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
