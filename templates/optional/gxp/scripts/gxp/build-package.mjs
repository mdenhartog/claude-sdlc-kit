// Builds the GAMP 5 validation package for one evidence run (pnpm gxp:package [run-id]):
// HTML report, traceability matrix, deviations, manual test scripts, IQ environment record,
// summary report draft, copied evidence and a SHA-256 manifest.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { csvCell, escapeHtml as h, listFiles, loadValidation, PACKAGES, readJson, RUNS, sha256File } from "./lib.mjs";

const runId = process.argv[2] ?? (existsSync(path.join(RUNS, "LATEST")) ? readFileSync(path.join(RUNS, "LATEST"), "utf8").trim() : "");
const runDir = path.join(RUNS, runId);
if (!runId || !existsSync(path.join(runDir, "run.json"))) {
  console.error(`No evidence run found (${runId || "none"}). Run pnpm --filter web e2e:gxp first.`);
  process.exit(1);
}

const run = readJson(path.join(runDir, "run.json"));
const { system, urs, risks, scenarios } = loadValidation();
const records = readdirSync(runDir)
  .filter((d) => statSync(path.join(runDir, d)).isDirectory())
  .flatMap((scenarioId) =>
    readdirSync(path.join(runDir, scenarioId)).map((project) => ({
      dir: `evidence/${scenarioId}/${project}`,
      ...readJson(path.join(runDir, scenarioId, project, "record.json")),
    })),
  );

const resultOf = (scenarioId) => {
  const rs = records.filter((r) => r.scenarioId === scenarioId);
  if (rs.length === 0) return "NOT EXECUTED";
  return rs.every((r) => r.status === "passed" && (r.notExecuted ?? []).length === 0) ? "PASS" : "FAIL";
};

const deviations = records.flatMap((r) => {
  const items = [
    ...(r.steps ?? []).filter((s) => s.status === "failed").map((s) => ({ r, item: s.id, expected: s.expected, actual: s.error ?? s.actual ?? "", at: s.finishedAt })),
    ...(r.checks ?? []).filter((c) => c.status === "failed").map((c) => ({ r, item: c.id, expected: c.expected, actual: c.actual, at: c.checkedAt })),
    ...(r.notExecuted ?? []).map((id) => ({ r, item: id, expected: "executed", actual: "not executed", at: r.finishedAt })),
  ];
  // A failed test without a failed step/check (timeout, crash) is a deviation of its own.
  if (items.length === 0 && r.status !== "passed") items.push({ r, item: "test", expected: "passed", actual: (r.errors ?? []).join(" | ") || r.status, at: r.finishedAt });
  return items;
});

const pkg = path.join(PACKAGES, runId);
rmSync(pkg, { recursive: true, force: true });
mkdirSync(pkg, { recursive: true });
cpSync(runDir, path.join(pkg, "evidence"), { recursive: true });

// --- traceability matrix + deviations (CSV) --------------------------------------------------
const riskOf = (id) => risks.find((r) => r.urs === id);
const matrix = urs.map((req) => {
  const covering = scenarios.filter((s) => (s.urs ?? []).includes(req.id));
  return { req, risk: riskOf(req.id), covering, result: covering.length ? covering.map((s) => `${s.id}:${resultOf(s.id)}`).join(" ") : "NOT COVERED" };
});
writeFileSync(
  path.join(pkg, "traceability-matrix.csv"),
  ["URS,Requirement,GxP,Risk class,Rigour,Scenarios,Result", ...matrix.map((m) =>
    [m.req.id, m.req.text, m.req.gxp, m.risk?.riskClass, m.risk?.rigour, m.covering.map((s) => s.id).join(" "), m.result].map(csvCell).join(","))].join("\n") + "\n",
);
writeFileSync(
  path.join(pkg, "deviations.csv"),
  ["Deviation,Scenario,Project,Item,Expected,Actual,Timestamp (UTC),Assessment (QMS)", ...deviations.map((d, i) =>
    [`DEV-${String(i + 1).padStart(3, "0")}`, d.r.scenarioId, d.r.project, d.item, d.expected, d.actual, d.at, ""].map(csvCell).join(","))].join("\n") + "\n",
);
writeFileSync(path.join(pkg, "environment.json"), JSON.stringify({ ...run, system: { name: system.name, version: system.version, gampCategory: system.gampCategory } }, null, 2) + "\n");

// --- HTML report -----------------------------------------------------------------------------
const css = `body{font:15px/1.5 system-ui,sans-serif;margin:0;color:#1b1d21;background:#f7f5f0}main{max-width:1100px;margin:auto;padding:24px}
h1,h2,h3{line-height:1.2}table{border-collapse:collapse;width:100%;margin:8px 0 20px;background:#fff}th,td{border:1px solid #d6d3cc;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#ece9e2}.PASS,.passed{color:#1f6b2e;font-weight:600}.FAIL,.failed,.NOT{color:#a1261b;font-weight:600}tr.mismatch td{background:#fdecea}
.card{background:#fff;border:1px solid #d6d3cc;border-radius:8px;padding:16px;margin:16px 0}img.shot{max-width:260px;border:1px solid #ccc}
.sign td{height:42px}@media print{.noprint{display:none}}`;
const scenarioHtml = (s) => {
  const rs = records.filter((r) => r.scenarioId === s.id);
  const runs = rs.map((r) => `<h4>Project: ${h(r.project)} — <span class="${h(r.status)}">${h(r.status)}</span> · executed by ${h(r.executedBy)} · ${h(r.startedAt)} → ${h(r.finishedAt)}</h4>
  <table><tr><th>Step</th><th>Action</th><th>Expected result</th><th>Actual result</th><th>Result</th><th>Time (UTC)</th><th>Evidence</th></tr>
  ${(r.steps ?? []).map((st) => `<tr class="${st.status === "failed" ? "mismatch" : ""}"><td>${h(st.id)}</td><td>${h(st.action)}</td><td>${h(st.expected)}</td><td><pre>${h(st.error ?? st.actual)}</pre></td><td class="${h(st.status)}">${h(st.status)}</td><td>${h(st.finishedAt)}</td><td>${st.screenshot ? `<a href="${h(r.dir)}/${h(st.screenshot)}"><img class="shot" src="${h(r.dir)}/${h(st.screenshot)}" alt="Screenshot ${h(st.id)}"></a>` : "—"}</td></tr>`).join("")}</table>
  <table><tr><th>Data check</th><th>Description</th><th>Expected</th><th>Actual</th><th>Result</th></tr>
  ${(r.checks ?? []).map((c) => `<tr class="${c.status === "failed" ? "mismatch" : ""}"><td>${h(c.id)}</td><td>${h(c.description)}</td><td>${h(c.expected)}</td><td>${h(c.actual)}</td><td class="${h(c.status)}">${h(c.status)}</td></tr>`).join("")}</table>
  <p>Test data: ${(r.testData ?? []).map((t) => `${h(t.path)} (sha256 ${h(t.sha256)})`).join(", ") || "none"} · ${Object.entries(r.attachments ?? {}).filter(([n]) => !n.endsWith(".png")).map(([n, f]) => `<a href="${h(r.dir)}/${h(f)}">${h(n)}</a>`).join(" · ")}</p>`).join("");
  return `<section class="card" id="${h(s.id)}"><h3>${h(s.id)} — ${h(s.title)} <span class="${resultOf(s.id).split(" ")[0]}">${h(resultOf(s.id))}</span></h3>
  <p><b>Requirements:</b> ${h((s.urs ?? []).join(", "))} · <b>Risk:</b> ${h(s.risk)} · <b>Rigour:</b> ${h(s.rigour)}</p><p><b>Objective:</b> ${h(s.objective)}</p>
  <p><b>Preconditions:</b></p><ul>${(s.preconditions ?? []).map((p) => `<li>${h(p)}</li>`).join("")}</ul>${runs || "<p class=\"NOT\">Not executed in this run.</p>"}</section>`;
};
const total = scenarios.length;
const passed = scenarios.filter((s) => resultOf(s.id) === "PASS").length;
writeFileSync(path.join(pkg, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Validation package ${h(runId)}</title><style>${css}</style><main>
<h1>Validation package — ${h(system.name)} ${h(system.version)}</h1>
<p>Run <b>${h(runId)}</b> · ${h(run.startedAt)} → ${h(run.finishedAt)} · base URL ${h(run.baseURL)} · executed by ${h(run.executedBy)} · git ${h(run.git?.commit)}${run.git?.dirty ? " (uncommitted changes!)" : ""}</p>
<p><b>Result:</b> ${passed}/${total} scenarios passed · ${deviations.length} deviation(s) · GAMP category ${h(system.gampCategory)} · Part 11: ${h(system.regulations?.part11)} · Annex 11: ${h(system.regulations?.annex11)}</p>
<p class="noprint">Files: <a href="traceability-matrix.csv">traceability matrix</a> · <a href="deviations.csv">deviations</a> · <a href="manual-test-scripts.html">manual test scripts</a> · <a href="environment.json">environment (IQ)</a> · <a href="validation-summary-report.md">summary report draft</a> · <a href="manifest.json">manifest</a></p>
<h2>Traceability matrix</h2><table><tr><th>URS</th><th>Requirement</th><th>GxP</th><th>Risk</th><th>Rigour</th><th>Scenarios</th><th>Result</th></tr>
${matrix.map((m) => `<tr><td>${h(m.req.id)}</td><td>${h(m.req.text)}</td><td>${h(m.req.gxp)}</td><td>${h(m.risk?.riskClass)}</td><td>${h(m.risk?.rigour)}</td><td>${m.covering.map((s) => `<a href="#${h(s.id)}">${h(s.id)}</a>`).join(" ")}</td><td>${h(m.result)}</td></tr>`).join("")}</table>
<h2>Deviations</h2>${deviations.length ? `<table><tr><th>Id</th><th>Scenario</th><th>Project</th><th>Item</th><th>Expected</th><th>Actual</th></tr>${deviations.map((d, i) => `<tr class="mismatch"><td>DEV-${String(i + 1).padStart(3, "0")}</td><td>${h(d.r.scenarioId)}</td><td>${h(d.r.project)}</td><td>${h(d.item)}</td><td>${h(d.expected)}</td><td>${h(d.actual)}</td></tr>`).join("")}</table>` : "<p class=\"PASS\">No deviations.</p>"}
<h2>Execution environment (IQ)</h2><pre>${h(JSON.stringify({ host: run.host, playwright: run.playwright, projects: run.projects, images: run.images }, null, 2))}</pre>
<h2>Scenarios</h2>${scenarios.map(scenarioHtml).join("")}
<h2>Review and approval (to be completed in the QMS)</h2><table class="sign"><tr><th>Role</th><th>Name</th><th>Signature / e-signature reference</th><th>Date</th></tr><tr><td>Executed / witnessed by</td><td></td><td></td><td></td></tr><tr><td>Reviewed by (validation)</td><td></td><td></td><td></td></tr><tr><td>Approved by (QA)</td><td></td><td></td><td></td></tr></table>
</main></html>\n`);

// --- manual test scripts (same source, for re-execution by hand) -----------------------------
writeFileSync(path.join(pkg, "manual-test-scripts.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Manual test scripts</title><style>${css}</style><main>
<h1>Manual test scripts — ${h(system.name)} ${h(system.version)}</h1><p>Generated from the same scenario files as the automated run ${h(runId)}. Record actual results in ink or in the QMS; do not modify the steps.</p>
${scenarios.map((s) => `<section class="card"><h2>${h(s.id)} — ${h(s.title)}</h2><p><b>Requirements:</b> ${h((s.urs ?? []).join(", "))} · <b>Risk:</b> ${h(s.risk)}</p><p><b>Objective:</b> ${h(s.objective)}</p><p><b>Preconditions:</b> ${h((s.preconditions ?? []).join(" · "))}</p><p><b>Test data:</b> ${h((s.testData ?? []).join(", ") || "none")}</p>
<table class="sign"><tr><th>Step</th><th>Action</th><th>Expected result</th><th>Actual result</th><th>Pass/Fail</th><th>Initials</th><th>Date</th></tr>${(s.steps ?? []).map((st) => `<tr><td>${h(st.id)}</td><td>${h(st.action)}</td><td>${h(st.expected)}</td><td></td><td></td><td></td><td></td></tr>`).join("")}</table>
<table class="sign"><tr><th>Data check</th><th>Description</th><th>Expected</th><th>Observed value</th><th>Pass/Fail</th><th>Initials</th></tr>${(s.dataChecks ?? []).map((c) => `<tr><td>${h(c.id)}</td><td>${h(c.description)}</td><td>${h(JSON.stringify(c.expected).replace(/\{\{system\.name\}\}/g, system.name))}</td><td></td><td></td><td></td></tr>`).join("")}</table></section>`).join("")}
</main></html>\n`);

// --- summary report draft --------------------------------------------------------------------
writeFileSync(path.join(pkg, "validation-summary-report.md"), `# Validation summary report (draft) — ${system.name} ${system.version}

> Draft generated from evidence run ${runId}. Conclusions, acceptance and approval are the responsibility of QA in the QMS.

## Scope
${system.intendedUse ?? ""}
GAMP software category ${system.gampCategory}; 21 CFR Part 11: ${system.regulations?.part11}; EU Annex 11: ${system.regulations?.annex11}.

## Execution
- Run: ${runId} (${run.startedAt} → ${run.finishedAt}), base URL ${run.baseURL}, executed by ${run.executedBy}
- Software: git ${run.git?.commit}${run.git?.dirty ? " (uncommitted changes — not acceptable for a formal run)" : ""}

## Results
| Requirement | Risk | Scenarios | Result |
|---|---|---|---|
${matrix.map((m) => `| ${m.req.id} | ${m.risk?.riskClass ?? "-"} | ${m.covering.map((s) => s.id).join(", ") || "-"} | ${m.result} |`).join("\n")}

Scenarios passed: ${passed}/${total}. Deviations: ${deviations.length} (see deviations.csv; each requires an assessment in the QMS).

## Conclusion
_To be completed by QA._
`);

// --- manifest (last: covers every other file) ------------------------------------------------
const files = listFiles(pkg).map((file) => ({ path: path.relative(pkg, file).split(path.sep).join("/"), sha256: sha256File(file), bytes: statSync(file).size }));
writeFileSync(path.join(pkg, "manifest.json"), JSON.stringify({ runId, createdAt: new Date().toISOString(), algorithm: "sha256", files }, null, 2) + "\n");
console.log(`Package: ${path.relative(process.cwd(), pkg)} — ${passed}/${total} scenarios passed, ${deviations.length} deviation(s), ${files.length} files in manifest.`);
