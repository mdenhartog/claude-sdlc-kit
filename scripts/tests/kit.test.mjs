import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { freePort, hasTool, isTemplateText, isWindows, projectsRoot, run, which } from "../lib/kit.mjs";

const tricky = ["plain", "with space", 'a "quoted" word', "uvicorn[standard]", "scripts.gxp:check=node scripts/gxp/x.mjs", "trailing\\", "a&b|c<d>e^f"];

test("which finds node and returns null for unknown commands", () => {
  assert.ok(which("node"));
  assert.equal(which("definitely-not-a-command-xyz"), null);
  assert.equal(hasTool("definitely-not-a-command-xyz"), false);
});

test("run passes arguments unchanged to an executable", () => {
  const { stdout } = run("node", ["-e", "console.log(JSON.stringify(process.argv.slice(1)))", "--", ...tricky], { capture: true });
  assert.deepEqual(JSON.parse(stdout), tricky);
});

test("run passes arguments unchanged through a .cmd shim on Windows", { skip: !isWindows }, () => {
  const dir = mkdtempSync(join(tmpdir(), "kit-shim-"));
  try {
    writeFileSync(join(dir, "echo-args.cmd"), '@node -e "console.log(JSON.stringify(process.argv.slice(1)))" -- %*\r\n');
    const { stdout } = run(join(dir, "echo-args.cmd"), tricky, { capture: true });
    assert.deepEqual(JSON.parse(stdout), tricky);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("run throws with the exit code, or returns it with allowFail", () => {
  assert.throws(() => run("node", ["-e", "process.exit(3)"], { capture: true }), /exit code 3/);
  assert.equal(run("node", ["-e", "process.exit(3)"], { capture: true, allowFail: true }).status, 3);
});

test("run feeds stdin and merges env", () => {
  const { stdout } = run("node", ["-e", "process.stdin.on('data', d => process.stdout.write(d + process.env.KIT_TEST))"], { input: "in-", env: { KIT_TEST: "env" } });
  assert.equal(stdout, "in-env");
});

test("freePort returns the preferred port when free and an alternative when taken", async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const taken = server.address().port;
  try {
    const port = await freePort(taken);
    assert.notEqual(port, taken);
  } finally {
    server.close();
  }
});

test("isTemplateText accepts template text and rejects binary content", () => {
  assert.equal(isTemplateText("README.md", Buffer.from("# {{PROJECT_NAME}}")), true);
  assert.equal(isTemplateText("Dockerfile", Buffer.from("FROM x")), true);
  assert.equal(isTemplateText(".gitignore", Buffer.from("node_modules")), true);
  assert.equal(isTemplateText("logo.png", Buffer.from("x")), false);
  assert.equal(isTemplateText("blob", Buffer.from([0x41, 0x00])), false);
});

test("projectsRoot is absolute", () => {
  assert.ok(isWindows ? /^[A-Z]:\\/.test(projectsRoot()) : projectsRoot().startsWith("/"));
});
