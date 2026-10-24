// Dependency watch: after a manifest is edited, report dependencies that no active
// guardrail covers, so Claude proposes /sdlc:add-guardrail instead of silently using them.
// Coverage comes from guardrails/deps-map.json (kit) and .sdlc/project.json "activeGuardrails".
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isKitProject, readEvent, repoRoot } from "./lib.mjs";

const MANIFESTS = new Set(["package.json", "pyproject.toml", "app.json", "app.config.ts", "build.gradle", "build.gradle.kts", "go.mod", "Cargo.toml"]);

const event = readEvent();
const filePath = event.tool_input?.file_path;
if (!filePath || !MANIFESTS.has(path.basename(filePath)) || !existsSync(filePath)) process.exit(0);

const root = repoRoot(event.cwd || path.dirname(filePath));
if (!isKitProject(root)) process.exit(0);

const here = path.dirname(fileURLToPath(import.meta.url));
const depsMap = JSON.parse(readFileSync(path.join(here, "..", "..", "guardrails", "deps-map.json"), "utf8"));
const project = JSON.parse(readFileSync(path.join(root, ".sdlc", "project.json"), "utf8"));
const active = new Set(project.activeGuardrails || []);
const ignored = new Set(project.ignoredDependencies || []);

function dependencies(file) {
  const text = readFileSync(file, "utf8");
  const name = path.basename(file);
  if (name === "package.json") {
    const pkg = JSON.parse(text);
    return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
  }
  if (name === "pyproject.toml") {
    // Matches quoted requirement strings such as "fastapi>=0.115" in dependency arrays.
    return [...text.matchAll(/^\s*"([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*(?:[<>=!~;].*)?"\s*,?\s*$/gm)].map((m) => m[1].toLowerCase());
  }
  if (name === "go.mod") return ["go"];
  if (name === "Cargo.toml") return ["rust"];
  if (name.startsWith("build.gradle")) return ["kotlin"];
  return [];
}

const uncovered = dependencies(filePath).filter((dep) => {
  if (ignored.has(dep) || dep.startsWith("@types/")) return false;
  const guardrail = depsMap.covered[dep];
  if (guardrail === undefined) return !depsMap.generic.includes(dep);
  return guardrail !== null && !active.has(guardrail);
});

if (uncovered.length === 0) process.exit(0);

const message = `dependency-watch (sdlc-kit): ${path.basename(filePath)} bevat dependencies zonder actieve guardrail: ${uncovered.join(", ")}.
Bespreek met de gebruiker: (a) /sdlc:add-guardrail <naam> voor elk betekenisvol framework/systeem, (b) bestaande guardrail activeren in CLAUDE.md en .sdlc/project.json, of (c) als triviale utility toevoegen aan "ignoredDependencies" in .sdlc/project.json. Controleer ook licentie en onderhoud (secure-by-design, supply chain).`;
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: message } }));
process.exit(0);
