// new-project.mjs: plugin source, owner and the repair run on a folder that already holds the project.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLI = join(kit, "scripts", "new-project.mjs");
const { githubRepoOf, kitRepoOf, preCommitInstallArgs, PRE_COMMIT_PYTHON } = await import(pathToFileURL(join(kit, "scripts", "lib", "kit.mjs")).href);
const { marketplaceSource, planPlugins } = await import(pathToFileURL(join(kit, "scripts", "lib", "plugins.mjs")).href);
const write = (dir, f, text) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
const cli = (...args) => execFileSync("node", [CLI, ...args, "--skip-plugins"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

test("the plugin marketplace is the kit's repository, never the project owner", () => {
  const settings = readFileSync(join(kit, "templates", "project", ".claude", "settings.json"), "utf8");
  assert.match(settings, /"repo": "\{\{KIT_REPO\}\}"/);
  assert.equal(githubRepoOf("https://github.com/acme/claude-sdlc-kit.git"), "acme/claude-sdlc-kit");
  assert.equal(githubRepoOf("git@github.com:acme/claude-sdlc-kit.git"), "acme/claude-sdlc-kit");
  assert.equal(githubRepoOf("https://bitbucket.org/acme/kit.git"), null);
  assert.match(kitRepoOf(kit), /^[\w.-]+\/[\w.-]+$/);
});

test("pre-commit is installed on a pinned, released Python", () => {
  assert.deepEqual(preCommitInstallArgs.slice(-3), ["--python", PRE_COMMIT_PYTHON, "pre-commit"]);
  assert.match(PRE_COMMIT_PYTHON, /^3\.1[2-4]$/, "a Python that every hook dependency ships wheels for");
});

test("running again on an existing kit project repairs the owner and the plugin source instead of failing", () => {
  const dir = mkdtempSync(join(tmpdir(), "new-project-repair-"));
  write(dir, ".sdlc/project.json", "{}\n");
  write(dir, ".git/hooks/pre-commit", "#!/bin/sh\n");
  write(dir, ".claude/settings.json", `${JSON.stringify({ extraKnownMarketplaces: { "claude-sdlc-kit": { source: { source: "github", repo: "OWNER/claude-sdlc-kit" } } } }, null, 2)}\n`);
  write(dir, "deploy/charts/app/values.yaml", "api:\n  image: { repository: ghcr.io/OWNER/demo/api }\n");
  const out = cli("--name", "Demo", "--path", dir, "--owner", "acme", "--kit-repo", "acme/claude-sdlc-kit");
  assert.match(out, /already a kit project/);
  assert.match(readFileSync(join(dir, "deploy", "charts", "app", "values.yaml"), "utf8"), /ghcr\.io\/acme\/demo\/api/);
  assert.equal(JSON.parse(readFileSync(join(dir, ".claude", "settings.json"), "utf8")).extraKnownMarketplaces["claude-sdlc-kit"].source.repo, "acme/claude-sdlc-kit");
});

test("a non-empty folder that is not a kit project is refused, and a bad owner is rejected", () => {
  const dir = mkdtempSync(join(tmpdir(), "new-project-foreign-"));
  write(dir, "notes.txt", "mine\n");
  assert.throws(() => cli("--name", "Demo", "--path", dir, "--owner", "acme"), /not a project made with this kit/);
  assert.throws(() => cli("--name", "Demo", "--path", dir, "--owner", "acme/x"), /--owner must be/);
});

test("plugins: pinned marketplace sources, installed ones are kept, a plugin from another marketplace is not installed twice", () => {
  assert.equal(marketplaceSource({ source: "github", repo: "obra/superpowers", ref: "v7.0.1" }), "https://github.com/obra/superpowers.git#v7.0.1");
  assert.equal(marketplaceSource({ source: "github", repo: "expo/skills" }), "https://github.com/expo/skills.git");
  const settings = { enabledPlugins: { "sdlc@claude-sdlc-kit": true, "superpowers@superpowers-dev": true, "hud@hud": true, "expo@expo-plugins": false } };
  const installed = [
    { id: "sdlc@claude-sdlc-kit", scope: "local", enabled: true, projectPath: "C:\\Projects\\demo" },
    { id: "superpowers@claude-plugins-official", version: "6.4.2", scope: "user", enabled: true },
  ];
  assert.deepEqual(planPlugins(settings, installed, "c:\\projects\\demo\\"), [
    { id: "sdlc@claude-sdlc-kit", action: "present" },
    { id: "superpowers@superpowers-dev", action: "duplicate", other: "superpowers@claude-plugins-official 6.4.2" },
    { id: "hud@hud", action: "install" },
  ]);
});
