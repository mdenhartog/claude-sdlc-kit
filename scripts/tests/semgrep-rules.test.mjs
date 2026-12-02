// The kit's own Semgrep rules (templates/project/.semgrep/kit-rules.yml) that every generated project runs in
// pre-commit and CI. A filter key (metavariable-*, pattern-not*, pattern-inside) beside pattern-either at a
// rule's top level is ignored by Semgrep, so the rule fires on everything its pattern-either matches. The
// structural test guards that; the behaviour tests run the rules in the same pinned image as the template's
// pre-commit hook, and are skipped when Docker is not available.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../lib/kit.mjs";

const KIT = fileURLToPath(new URL("../../", import.meta.url));
const SEMGREP_DIR = path.join(KIT, "templates", "project", ".semgrep");
const RULES = path.join(SEMGREP_DIR, "kit-rules.yml");
/** The image the template's pre-commit hook pins, so the test runs the Semgrep version projects run. */
const IMAGE = /semgrep\/semgrep:[\w.]+/.exec(
  readFileSync(path.join(KIT, "templates", "project", ".pre-commit-config.yaml"), "utf8"),
)[0];
const hasDocker = run("docker", ["info", "--format", "{{.ServerVersion}}"], { capture: true, allowFail: true }).status === 0;

/** Each rule as its id and the keys at its top level (the lines indented one level below `- id:`). */
function rules() {
  const blocks = readFileSync(RULES, "utf8").split(/\r?\n(?=  - id:)/).slice(1);
  return blocks.map((block) => ({
    id: /^  - id:\s*(\S+)/.exec(block)[1],
    keys: [...block.matchAll(/^    ([\w-]+):/gm)].map((m) => m[1]),
  }));
}

test("kit-rules.yml has no filter key beside pattern-either at a rule's top level", () => {
  const all = rules();
  assert.ok(all.length > 0, "kit-rules.yml has rules");
  for (const { id, keys } of all) {
    const filters = keys.filter((k) => /^(metavariable-|pattern-not|pattern-inside$|focus-metavariable$)/.test(k));
    assert.deepEqual(filters, [], `${id}: put ${filters.join(", ")} inside a patterns: list`);
  }
});

/** Runs the kit rules on one JavaScript file in the pinned image without network; returns the reported lines. */
function scanJs(source) {
  const scratch = mkdtempSync(path.join(tmpdir(), "kit-semgrep-"));
  try {
    writeFileSync(path.join(scratch, "app.js"), source);
    const result = run("docker", ["run", "--rm", "--network=none", "-e", "SEMGREP_SEND_METRICS=off",
      "--mount", `type=bind,source=${scratch},target=/scan,readonly`,
      "--mount", `type=bind,source=${SEMGREP_DIR},target=/rules,readonly`,
      "-w", "/scan", IMAGE, "semgrep", "scan", "--config", "/rules/kit-rules.yml", "--json",
      "--metrics=off", "--disable-version-check", "app.js"], { capture: true, allowFail: true });
    assert.equal(result.status, 0, result.stderr.slice(-1500));
    return JSON.parse(result.stdout).results.map((r) => `${r.start.line} ${r.check_id.split(".").pop()}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

test("kit-token-in-web-storage reports a token key and not a theme key", { skip: !hasDocker && "Docker is not available", timeout: 600_000 }, () => {
  const found = scanJs([
    "localStorage.setItem('access_token', t);",
    "sessionStorage.setItem('refreshToken', t);",
    "localStorage.setItem('theme', 'light');",
    "sessionStorage.setItem('click-session-id', id);",
    "",
  ].join("\n"));
  assert.deepEqual(found, ["1 kit-token-in-web-storage", "2 kit-token-in-web-storage"]);
});
