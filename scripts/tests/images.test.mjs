// templates/project/scripts/images.mjs: image names follow the GitHub repository the project lives in.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(kit, "templates", "project", "scripts", "images.mjs");
const images = await import(pathToFileURL(SCRIPT).href);
const write = (dir, f, text) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
const read = (dir, f) => readFileSync(join(dir, f), "utf8");

function project({ owner = "mdenhartog", remote } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "images-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  if (remote) execFileSync("git", ["remote", "add", "origin", remote], { cwd: dir });
  write(dir, "deploy/charts/app/values.yaml", `api:\n  image: { repository: ghcr.io/${owner}/notes/api }\nweb:\n  image: { repository: ghcr.io/${owner}/notes/web }\nproxy:\n  image: { repository: ghcr.io/other-vendor/proxy/proxy }\n`);
  write(dir, "deploy/charts/component/values.yaml", `image: { repository: ghcr.io/${owner}/notes/component }\n`);
  return dir;
}
const cli = (dir, command, env = {}) => {
  try {
    return { status: 0, out: execFileSync("node", [SCRIPT, command], { cwd: dir, encoding: "utf8", stdio: "pipe", env: { ...process.env, GITHUB_REPOSITORY: "", ...env } }) };
  } catch (error) {
    return { status: error.status, out: `${error.stdout}${error.stderr}` };
  }
};

test("the repository owner and name come from an https or ssh GitHub remote", () => {
  assert.equal(images.githubRepoOf("https://github.com/Emsere/notes.git"), "Emsere/notes");
  assert.equal(images.githubRepoOf("git@github.com:mdenhartog/notes.git"), "mdenhartog/notes");
  assert.equal(images.githubRepoOf("https://bitbucket.org/acme/notes.git"), null);
});

test("images that already follow the repository pass", () => {
  const dir = project({ remote: "https://github.com/mdenhartog/notes.git" });
  assert.equal(cli(dir, "check").status, 0);
});

test("moving the repository to an organisation: check fails, sync follows, other vendors' images stay", () => {
  const dir = project({ remote: "git@github.com:Emsere/notes.git" });
  const check = cli(dir, "check");
  assert.equal(check.status, 1);
  assert.match(check.out, /ghcr\.io\/mdenhartog\/notes\/ but the repository is emsere\/notes/);
  assert.equal(cli(dir, "sync").status, 0);
  assert.match(read(dir, "deploy/charts/app/values.yaml"), /ghcr\.io\/emsere\/notes\/api/);
  assert.match(read(dir, "deploy/charts/app/values.yaml"), /ghcr\.io\/other-vendor\/proxy\/proxy/);
  assert.match(read(dir, "deploy/charts/component/values.yaml"), /ghcr\.io\/emsere\/notes\/component/);
  assert.equal(cli(dir, "check").status, 0);
});

test("in GitHub Actions the repository comes from GITHUB_REPOSITORY, also for the placeholder OWNER", () => {
  const dir = project({ owner: "OWNER" });
  const check = cli(dir, "check", { GITHUB_REPOSITORY: "mdenhartog/notes-app" });
  assert.equal(check.status, 1);
  assert.match(check.out, /repository is mdenhartog\/notes-app/);
});

test("OWNER with no remote and nothing known is a warning, not a failure", () => {
  const dir = project({ owner: "OWNER" });
  const check = cli(dir, "check", { PATH: dirname(process.execPath), Path: dirname(process.execPath) });
  assert.equal(check.status, 0);
});
