#!/usr/bin/env node
// End-to-end smoketest of the kit (Windows, Linux, macOS): runs the kit's own checks, scaffolds a
// throwaway project with new-project.mjs, then runs the backend checks, web/token checks, the
// prod-like Docker stack with Playwright e2e, the GAMP 5 evidence track and Helm lint/render/
// kubeconform (via Docker). Prints a summary table and exits non-zero when a check fails.
//
//   node scripts/smoketest.mjs                       # scaffolds <projects>/sdlc-smoketest (mobile: expo)
//   node scripts/smoketest.mjs --mobile none --keep  # keep the project and containers afterwards
//   node scripts/smoketest.mjs --no-gxp              # skip the GAMP 5 validation track
//   (the kit checks include scripts/components-smoketest.mjs: every agent platform template with the latest libraries)
//   node scripts/smoketest.mjs --host <addr>         # where the published ports are reachable (default 127.0.0.1)
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, appendFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { green, projectsRoot, red, run } from "./lib/kit.mjs";

const { values: opts } = parseArgs({
  options: {
    path: { type: "string", default: join(projectsRoot(), "sdlc-smoketest") },
    mobile: { type: "string", default: "expo" },
    "no-gxp": { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
    host: { type: "string", default: "127.0.0.1" },
  },
});
if (!["expo", "capacitor", "none"].includes(opts.mobile)) throw new Error("--mobile must be expo, capacitor or none");
const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const project = resolve(opts.path);
const gxp = !opts["no-gxp"];
const backend = join(project, "backend");
const web = join(project, "apps", "web");
const results = [];

/** A check passes when its function returns without throwing and does not return false. */
function check(name, fn) {
  const started = Date.now();
  let ok = true;
  let output = "";
  try {
    if (fn() === false) ok = false;
  } catch (error) {
    ok = false;
    output = String(error.message ?? error);
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  results.push({ check: name, result: ok ? "PASS" : "FAIL", seconds });
  console.log((ok ? green : red)(`[${ok ? "PASS" : "FAIL"}] ${name} (${seconds}s)`));
  if (!ok && output) for (const line of output.split(/\r?\n/).slice(-25)) console.log(`    ${line}`);
  return ok;
}

/** Runs a command quietly; output is only shown when it fails. */
const sh = (command, args, cwd, extra = {}) => run(command, args, { cwd, capture: true, ...extra });

function stopStack() {
  if (existsSync(join(project, "compose.yaml"))) {
    run("docker", ["compose", "--profile", "prod-like", "down", "-v"], { cwd: project, capture: true, allowFail: true });
  }
}

// 1. kit itself
check("kit: hook tests", () => sh("node", ["--test", "plugins/sdlc/hooks/tests/*.test.mjs"], kitRoot));
check("kit: script helper tests", () => sh("node", ["--test", "scripts/tests/*.test.mjs"], kitRoot));
check("kit: control room tests (decisions, texts, store, GitHub adapter, runner)", () => sh("node", ["--test", "plugins/sdlc/skills/control-room/scripts/*.test.mjs"], kitRoot));
check("kit: plugin manifest valid", () => sh("claude", ["plugin", "validate", "plugins/sdlc"], kitRoot));
check("kit: manual builds from the kit sources", () => sh("node", ["scripts/build-manual.mjs"], kitRoot));
check("kit: agent platform templates pass every check with the latest libraries", () => sh("node", ["scripts/components-smoketest.mjs"], kitRoot));

// 2. scaffold
if (existsSync(project)) {
  stopStack();
  rmSync(project, { recursive: true, force: true });
}
const scaffolded = check(`scaffold (${opts.mobile}, ${gxp ? "gxp" : "no gxp"})`, () =>
  sh("node", ["scripts/new-project.mjs", "--name", "SDLC Smoketest", "--path", project, "--mobile", opts.mobile, "--skip-plugins", ...(gxp ? ["--gxp"] : [])], kitRoot));
if (!scaffolded) {
  console.log(red("Scaffold failed; see output above."));
  process.exit(1);
}
check("claude settings: valid JSON, pinned plugins, Claude HUD", () => {
  const settings = JSON.parse(readFileSync(join(project, ".claude", "settings.json"), "utf8"));
  const markets = settings.extraKnownMarketplaces;
  return settings.enabledPlugins["claude-hud@claude-hud"] === true
    && markets["claude-hud"].source.ref === "v0.13.0"
    && markets["superpowers-dev"].source.ref === "v7.0.1"
    && settings.enabledPlugins["sdlc@claude-sdlc-kit"] === true;
});

// 3. backend
check("backend: pytest + coverage", () => sh("uv", ["run", "pytest"], backend));
check("backend: ruff check", () => sh("uv", ["run", "ruff", "check", "."], backend));
check("backend: ruff format", () => sh("uv", ["run", "ruff", "format", "--check", "."], backend));
check("backend: pyright strict", () => sh("uv", ["run", "pyright"], backend));
check("backend: bandit", () => sh("uv", ["run", "bandit", "-q", "-c", "pyproject.toml", "-r", "app"], backend));
check("backend: vulture", () => sh("uv", ["run", "vulture"], backend));
check("backend: xenon", () => sh("uv", ["run", "xenon", "--max-absolute", "B", "--max-modules", "A", "--max-average", "A", "app"], backend));
check("backend: deptry", () => sh("uv", ["run", "deptry", "."], backend));
check("backend: pip-audit", () => sh("uv", ["run", "pip-audit"], backend));

// 4. web + tokens
check("tokens: contrast tests", () => sh("node", ["--test"], join(project, "packages", "tokens")));
check("tokens: generated files current", () => sh("node", ["packages/tokens/build.mjs", "--check"], project));
check("web: typecheck", () => sh("pnpm", ["typecheck"], web));
check("web: eslint", () => sh("pnpm", ["lint"], web));
check("web: vitest + axe + coverage", () => sh("pnpm", ["test"], web));
check("web: vite build", () => sh("pnpm", ["build"], web));
check("workspace: knip", () => sh("pnpm", ["knip"], project));
check("workspace: audit (accepted risks time-boxed + scoped)", () => sh("pnpm", ["run", "audit"], project));
check("architecture: model, overview and imports agree", () => sh("node", ["scripts/architecture.mjs", "check"], project));
if (opts.mobile === "expo") {
  const mobile = join(project, "apps", "mobile");
  check("mobile: expo typecheck", () => sh("pnpm", ["exec", "tsc", "--noEmit"], mobile));
  check("mobile: expo-doctor", () => sh("pnpm", ["dlx", "expo-doctor"], mobile));
  check("mobile: build-time packages absent from app bundle", () => sh("pnpm", ["run", "check:mobile-bundle"], project));
}

// 4b. commit-level hooks exactly as a developer gets them (semgrep and gitleaks run in Docker)
check("pre-commit: commit-stage hooks on all files", () => sh("pre-commit", ["run", "--all-files"], project, { env: { SKIP: "no-commit-to-branch" } }));
check("pre-commit: push-stage hooks (pyright, bandit, eslint, tsc, generated docs) on all files", () => sh("pre-commit", ["run", "--all-files", "--hook-stage", "pre-push"], project, { env: { SKIP: "no-commit-to-branch" } }));
check("check unit: lint, types, security and the affected tests of a backend file", () => sh("node", ["scripts/check.mjs", "unit", "--files", "backend/app/main.py"], project));
check("check unit: a web file runs eslint, tsc and the related tests", () => sh("node", ["scripts/check.mjs", "unit", "--files", "apps/web/src/main.tsx"], project));
check("integrate and ci-changes: status and path scoping work in a generated project", () => {
  const status = sh("node", ["scripts/integrate.mjs", "status"], project);
  if (!/no run yet/.test(status.stdout ?? status)) throw new Error("unexpected integrate status");
  sh("node", ["scripts/ci-changes.mjs", "--files", "README.md"], project);
});
check("feature and ci-triage: one CI run per feature, repair rounds per unit (scripts load in a generated project)", () => {
  const usage = run("node", ["scripts/feature.mjs"], { cwd: project, capture: true, allowFail: true });
  if (usage.status !== 2) throw new Error(`feature.mjs without arguments should print its usage (exit 2), got ${usage.status}`);
  const triaged = sh("node", ["scripts/ci-triage.mjs", "--job", "docs", "--log", "README.md", "--head", "HEAD", "--json"], project);
  if (!/"rounds"/.test(triaged.stdout ?? triaged)) throw new Error("unexpected ci-triage output");
});

// 5. containers + e2e
const webPort = readFileSync(join(project, ".env"), "utf8").match(/^WEB_PORT=(\d+)/m)[1];
check("docker: prod-like build + healthy", () => sh("docker", ["compose", "--profile", "prod-like", "up", "-d", "--build", "--wait"], project));
check("docker: hadolint", () => {
  for (const file of ["backend/Dockerfile", "apps/web/Dockerfile"]) {
    sh("docker", ["run", "--rm", "-i", "hadolint/hadolint:v2.15.1"], project, { input: readFileSync(join(project, file), "utf8") });
  }
});
check("e2e: playwright install", () => sh("pnpm", ["exec", "playwright", "install", "chromium"], web));
const e2eEnv = { E2E_BASE_URL: `http://${opts.host}:${webPort}` };
check("e2e: playwright (3 viewports + axe + headers)", () => sh("pnpm", ["exec", "playwright", "test"], web, { env: e2eEnv }));
if (gxp) {
  const latestRun = () => readFileSync(join(project, "validation", "evidence", "runs", "LATEST"), "utf8").split(/\r?\n/)[0].trim();
  const gxpEnv = { ...e2eEnv, GXP_EXECUTED_BY: "smoketest" };
  check("gxp: scenario check (traceability, rigour, automation)", () => sh("pnpm", ["gxp:check"], project));
  check("gxp: evidence run (playwright, desktop + mobile)", () => sh("pnpm", ["e2e:gxp"], web, { env: gxpEnv }));
  check("gxp: build validation package", () => sh("pnpm", ["gxp:package"], project));
  let runId = "";
  try { runId = latestRun(); } catch { /* reported by the next check */ }
  const packageDir = `validation/packages/${runId}`;
  check("gxp: verify package (sha256 manifest)", () => sh("pnpm", ["gxp:verify", packageDir], project));
  check("gxp: tampering is detected", () => {
    const copy = join(mkdtempSync(join(tmpdir(), "gxp-tamper-")), runId);
    try {
      cpSync(join(project, packageDir), copy, { recursive: true });
      appendFileSync(join(copy, "index.html"), "<!-- tampered -->\n");
      return run("node", ["scripts/gxp/verify-package.mjs", copy], { cwd: project, capture: true, allowFail: true }).status !== 0;
    } finally {
      rmSync(dirname(copy), { recursive: true, force: true });
    }
  });
  check("gxp: a failed data check becomes one deviation per project", () => {
    const scenarioFile = join(project, "validation", "scenarios", "TS-001-landing-page.yaml");
    const original = readFileSync(scenarioFile, "utf8");
    writeFileSync(scenarioFile, original.replace('equals: "{{system.name}}"', 'equals: "Deliberately wrong"'));
    try {
      run("pnpm", ["e2e:gxp"], { cwd: web, capture: true, allowFail: true, env: gxpEnv });
      sh("pnpm", ["gxp:package"], project);
      const latest = latestRun();
      const csv = readFileSync(join(project, "validation", "packages", latest, "deviations.csv"), "utf8");
      const rows = csv.trim().split(/\r?\n/).slice(1);
      const ansi = csv.includes("\x1b");
      const verified = run("pnpm", ["gxp:verify", `validation/packages/${latest}`], { cwd: project, capture: true, allowFail: true }).status === 0;
      const ok = rows.length === 2 && rows[0].includes('"TS-001","desktop","D1"') && !ansi && verified;
      if (!ok) throw new Error(`rows=${rows.length} ansi=${ansi} verified=${verified}`);
    } finally {
      writeFileSync(scenarioFile, original);
    }
  });
}

// 6. helm (via Docker, no local helm needed)
const deploy = join(project, "deploy").replaceAll("\\", "/");
const helm = ["run", "--rm", "-v", `${deploy}:/deploy`, "alpine/helm:3.19.0"];
check("helm: lint --strict", () => sh("docker", [...helm, "lint", "--strict", "/deploy/charts/app", "-f", "/deploy/envs/local/values.yaml"], project));
check("helm: render + kubeconform", () => {
  const rendered = sh("docker", [...helm, "template", "app", "/deploy/charts/app", "-f", "/deploy/envs/local/values.yaml"], project).stdout;
  sh("docker", ["run", "--rm", "-i", "ghcr.io/yannh/kubeconform:v0.8.0-alpine", "-strict", "-summary", "-"], project, { input: rendered });
});

if (!opts.keep) stopStack();

console.log("");
const width = Math.max(...results.map((r) => r.check.length));
console.log(`${"Check".padEnd(width)}  Result  Seconds`);
for (const r of results) console.log(`${r.check.padEnd(width)}  ${r.result.padEnd(6)}  ${r.seconds}`);
const failed = results.filter((r) => r.result === "FAIL").length;
if (failed > 0) {
  console.log(red(`${failed} check(s) failed.`));
  process.exit(1);
}
console.log(green(`All ${results.length} checks passed.`));
