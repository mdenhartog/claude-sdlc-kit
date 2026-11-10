// The architecture tooling that every generated project gets (templates/project/scripts/architecture.mjs).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const template = join(root, "templates", "project");
const SCRIPT = join(template, "scripts", "architecture.mjs");
const arch = await import(pathToFileURL(SCRIPT).href);

const templateModel = JSON.parse(readFileSync(join(template, "docs", "architecture", "model.json"), "utf8"));
const templateReadme = readFileSync(join(template, "docs", "architecture", "README.md"), "utf8").replaceAll("{{PROJECT_NAME}}", "Notes");

function project(files, model = templateModel, readme = templateReadme) {
  const dir = mkdtempSync(join(tmpdir(), "arch-check-"));
  const all = {
    "apps/web/package.json": `${JSON.stringify({ name: "web" })}\n`,
    "apps/web/src/main.tsx": `import { App } from "./App";\nimport tokens from "@notes/tokens";\n`,
    "apps/web/src/App.tsx": "export const App = () => null;\n",
    "packages/tokens/package.json": `${JSON.stringify({ name: "@notes/tokens" })}\n`,
    "packages/tokens/build.mjs": `import { readFileSync } from "node:fs";\n`,
    "backend/pyproject.toml": "[project]\nname = \"backend\"\n",
    "backend/app/__init__.py": "",
    "backend/app/main.py": "from fastapi import FastAPI\nfrom app.core.security import check\nfrom .routers import health\n",
    "backend/app/core/__init__.py": "",
    "backend/app/core/security.py": "import os\n",
    "backend/app/routers/__init__.py": "",
    "backend/app/routers/health.py": "from ..core import security\n",
    "deploy/charts/app/Chart.yaml": "name: app\n",
    "docs/architecture/model.json": `${JSON.stringify(model, null, 2)}\n`,
    "docs/architecture/README.md": readme,
    ...files,
  };
  for (const [name, text] of Object.entries(all)) {
    if (text === null) continue;
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text, "utf8");
  }
  return dir;
}

function withProject(files, fn, model, readme) {
  const dir = project(files, model, readme);
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the template model is valid and the template overview carries its rendered table", () => {
  assert.equal(templateModel.enforce, "block", "new projects enforce the architecture from the start");
  assert.equal(templateModel.status, "draft", "the baseline is approved during the setup, not in the template");
  assert.ok(templateReadme.includes(arch.renderTable(templateModel)), "run: node templates/project/scripts/architecture.mjs render --root templates/project");
  assert.ok(templateReadme.includes(arch.PENDING), "the sections the baseline fills in are marked");
});

test("a project that follows its model passes", () => {
  withProject({}, (dir) => assert.deepEqual(arch.checkArchitecture(dir).problems, []));
});

test("a code folder that no component owns is reported", () => {
  withProject({ "apps/admin/src/index.ts": "export {};\n" }, (dir) => {
    assert.match(arch.checkArchitecture(dir).problems.join("\n"), /apps\/admin is not part of any component/);
  });
});

test("an import across a boundary without a declared dependency is reported, a declared one passes", () => {
  const files = { "packages/tokens/build.mjs": `import { App } from "../../apps/web/src/App";\n` };
  withProject(files, (dir) => {
    assert.match(arch.checkArchitecture(dir).problems.join("\n"), /packages\/tokens\/build\.mjs: tokens imports \.\.\/\.\.\/apps\/web\/src\/App from web, but tokens may not depend on web/);
  });
  const allowed = structuredClone(templateModel);
  allowed.components.find((c) => c.id === "tokens").dependsOn = ["web"];
  const readme = templateReadme.replace(arch.renderTable(templateModel), arch.renderTable(allowed));
  withProject(files, (dir) => assert.deepEqual(arch.checkArchitecture(dir).problems, []), allowed, readme);
});

test("a workspace package import is resolved to its component", () => {
  const model = structuredClone(templateModel);
  model.components.find((c) => c.id === "web").dependsOn = ["api"];
  const readme = templateReadme.replace(arch.renderTable(templateModel), arch.renderTable(model));
  withProject({}, (dir) => {
    assert.match(arch.checkArchitecture(dir).problems.join("\n"), /apps\/web\/src\/main\.tsx: web imports @notes\/tokens from tokens/);
  }, model, readme);
});

test("python imports resolve inside their own project root; a nested component may be used by its parent, not the other way round", () => {
  const model = structuredClone(templateModel);
  model.components.push({ id: "api-core", name: "API core", kind: "backend", paths: ["backend/app/core"], responsibility: "Security helpers.", owns: [], dependsOn: [] });
  const files = {
    "agents/assistant/pyproject.toml": "[project]\nname = \"assistant\"\n",
    "agents/assistant/app/__init__.py": "",
    "agents/assistant/app/agent.py": "from app.tools import search\n",
    "agents/assistant/app/tools.py": "",
    "backend/app/core/security.py": "from app.config import settings\n",
    "backend/app/config.py": "",
  };
  model.components.push({ id: "assistant", name: "Assistant", kind: "agent", paths: ["agents/assistant"], responsibility: "Answers questions.", owns: [], dependsOn: [] });
  const readme = templateReadme.replace(arch.renderTable(templateModel), arch.renderTable(model));
  withProject(files, (dir) => {
    const problems = arch.checkArchitecture(dir).problems.join("\n");
    assert.doesNotMatch(problems, /agents\/assistant/, "app.tools inside the agent is the agent's own module, not the backend's");
    assert.doesNotMatch(problems, /backend\/app\/main\.py/, "the parent may use the nested component");
    assert.match(problems, /backend\/app\/core\/security\.py: api-core imports app\.config from api, but api-core may not depend on api/);
  }, model, readme);
});

test("a stale component table, an unknown dependency and an approved baseline with open sections are reported", () => {
  const changed = structuredClone(templateModel);
  changed.components[0].responsibility = "Something else.";
  withProject({}, (dir) => assert.match(arch.checkArchitecture(dir).problems.join("\n"), /component table does not match model\.json/), changed);

  const broken = structuredClone(templateModel);
  broken.components[0].dependsOn = ["nowhere"];
  withProject({}, (dir) => assert.match(arch.checkArchitecture(dir).problems.join("\n"), /web depends on unknown component nowhere/), broken);

  const approved = { ...structuredClone(templateModel), status: "approved" };
  withProject({}, (dir) => assert.match(arch.checkArchitecture(dir).problems.join("\n"), /baseline is approved but sections are still marked/), approved);
});

test("the command fails in block mode and only warns in warn mode", () => {
  const files = { "apps/admin/src/index.ts": "export {};\n" };
  withProject(files, (dir) => {
    const blocked = spawnSync(process.execPath, [SCRIPT, "check", "--root", dir], { encoding: "utf8" });
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /Architecture check failed/);
  });
  withProject(files, (dir) => {
    const warned = spawnSync(process.execPath, [SCRIPT, "check", "--root", dir], { encoding: "utf8" });
    assert.equal(warned.status, 0);
    assert.match(warned.stderr, /warn only/);
  }, { ...templateModel, enforce: "warn" });
});

test("init drafts a model from the folders of an older project, add registers a component and renders the table", () => {
  withProject({ "docs/architecture/model.json": null, "agents/assistant/app/__init__.py": "" }, (dir) => {
    const init = spawnSync(process.execPath, [SCRIPT, "init", "--root", dir], { encoding: "utf8" });
    assert.equal(init.status, 0, init.stderr);
    const model = arch.readModel(dir);
    assert.equal(model.enforce, "warn", "an upgraded project warns until its baseline is approved");
    assert.deepEqual(model.components.map((c) => `${c.id}:${c.kind}`), ["assistant:agent", "web:frontend", "api:backend", "platform:platform", "tokens:shared"]);

    const add = spawnSync(process.execPath, [SCRIPT, "add", "--root", dir, "--id", "tools", "--kind", "mcp-server", "--path", "deploy", "--responsibility", "Tools."], { encoding: "utf8" });
    assert.equal(add.status, 0, add.stderr);
    assert.ok(readFileSync(join(dir, "docs", "architecture", "README.md"), "utf8").includes("tools (`tools`) | mcp-server | Tools."));
  });
});
