// GAMP 5 scenario check (pnpm gxp:check): requirements, risks and scenarios are complete,
// consistent and traceable before anything is executed. Exits 1 with a list of problems.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { loadValidation, riskClass, ROOT } from "./lib.mjs";

const { system, urs, risks, scenarios } = loadValidation();
const problems = [];
const problem = (message) => problems.push(message);

if (!system.name) problem("validation/system.yaml: name is missing");
if (![3, 4, 5].includes(system.gampCategory)) problem("validation/system.yaml: gampCategory must be 3, 4 or 5");

const ursIds = new Set();
for (const req of urs) {
  if (!/^URS-\d{3,}$/.test(req.id ?? "")) problem(`URS id "${req.id}" must look like URS-001`);
  if (ursIds.has(req.id)) problem(`${req.id}: duplicate requirement id`);
  ursIds.add(req.id);
  if (!req.text) problem(`${req.id}: text is missing`);
  if (typeof req.gxp !== "boolean") problem(`${req.id}: gxp must be true or false`);
}

const riskByUrs = new Map();
for (const risk of risks) {
  if (!ursIds.has(risk.urs)) problem(`risk-assessment: ${risk.urs} is not a known requirement`);
  riskByUrs.set(risk.urs, risk);
  const computed = riskClass(risk);
  if (risk.riskClass !== computed) problem(`${risk.urs}: riskClass is "${risk.riskClass}" but the scores give "${computed}"`);
  if (!["scripted", "unscripted"].includes(risk.rigour)) problem(`${risk.urs}: rigour must be scripted or unscripted`);
  if (risk.riskClass !== "low" && risk.rigour !== "scripted") problem(`${risk.urs}: ${risk.riskClass} risk requires scripted testing`);
}

const coverage = new Map([...ursIds].map((id) => [id, []]));
const scenarioIds = new Set();
for (const s of scenarios) {
  const where = `scenarios/${s.file}`;
  if (!/^TS-\d{3,}$/.test(s.id ?? "")) problem(`${where}: id must look like TS-001`);
  if (!s.file.startsWith(`${s.id}-`)) problem(`${where}: file name must start with "${s.id}-"`);
  if (scenarioIds.has(s.id)) problem(`${s.id}: duplicate scenario id`);
  scenarioIds.add(s.id);
  for (const field of ["title", "objective", "risk", "rigour"]) if (!s[field]) problem(`${s.id}: ${field} is missing`);
  for (const id of s.urs ?? []) {
    if (!coverage.has(id)) problem(`${s.id}: references unknown requirement ${id}`);
    else coverage.get(id).push(s.id);
    const risk = riskByUrs.get(id);
    if (risk && risk.riskClass !== s.risk) problem(`${s.id}: risk "${s.risk}" differs from ${id} ("${risk.riskClass}")`);
    if (risk && risk.rigour === "scripted" && s.rigour !== "scripted") problem(`${s.id}: ${id} requires scripted testing`);
  }
  const stepIds = new Set();
  for (const step of s.steps ?? []) {
    if (stepIds.has(step.id)) problem(`${s.id}: duplicate step ${step.id}`);
    stepIds.add(step.id);
    if (!step.action || !step.expected) problem(`${s.id} ${step.id}: action and expected result are required`);
  }
  if (s.rigour === "scripted" && stepIds.size === 0) problem(`${s.id}: a scripted scenario needs steps`);
  for (const check of s.dataChecks ?? []) {
    const kinds = Object.keys(check.expected ?? {}).filter((k) => ["equals", "contains", "matches"].includes(k));
    if (kinds.length !== 1) problem(`${s.id} ${check.id}: expected needs exactly one of equals, contains, matches`);
  }
  if (s.risk === "high" && (s.dataChecks ?? []).length === 0) problem(`${s.id}: high-risk scenarios need at least one data check`);
  for (const file of s.testData ?? []) if (!existsSync(path.join(ROOT, file))) problem(`${s.id}: test data ${file} does not exist`);
  const spec = path.join(ROOT, "apps", "web", "e2e", "gxp", `${s.id}.gxp.spec.ts`);
  if (!existsSync(spec)) problem(`${s.id}: not automated — apps/web/e2e/gxp/${s.id}.gxp.spec.ts is missing`);
  else if (!readFileSync(spec, "utf8").includes(`"${s.id} `)) problem(`${s.id}: the spec's test title must start with "${s.id} "`);
}

for (const req of urs) {
  if (!riskByUrs.has(req.id)) problem(`${req.id}: no risk assessment`);
  if (req.gxp && coverage.get(req.id)?.length === 0) problem(`${req.id}: GxP requirement not covered by any scenario`);
}

console.log("Requirement  Risk     Rigour      Scenarios");
for (const req of urs) {
  const risk = riskByUrs.get(req.id);
  console.log(`${req.id.padEnd(12)} ${(risk?.riskClass ?? "-").padEnd(8)} ${(risk?.rigour ?? "-").padEnd(11)} ${(coverage.get(req.id) ?? []).join(", ") || "-"}`);
}
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`\nOK: ${urs.length} requirement(s), ${scenarios.length} scenario(s), all traced and automated.`);
