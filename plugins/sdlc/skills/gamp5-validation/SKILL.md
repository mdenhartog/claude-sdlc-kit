---
name: gamp5-validation
description: >
  GAMP 5 (Second Edition) computerised-system validation track for GxP-relevant functions, run
  alongside the normal SDLC: GxP impact assessment, system categorisation, user requirements with
  ids, risk assessment that sets test rigour, test scenarios traced to requirements, automated
  execution with Playwright that captures evidence per step (screenshots, video, trace, data
  checks, test-data hashes, timestamps, environment), manual re-execution scripts from the same
  source, and an audit-ready validation package with traceability matrix, deviations, IQ record,
  summary report draft and SHA-256 manifest. Use when a function, feature or system is GxP
  relevant (pharma, medical devices, regulated quality data), when the user mentions GAMP 5, CSV,
  CSA, 21 CFR Part 11, EU Annex 11, IQ/OQ/PQ or validation evidence, or runs /sdlc:gxp or
  /sdlc:validation-package.
---

# GAMP 5 validation track

The kit automates the **production of evidence** and keeps everything traceable. It never replaces the quality unit: **review, approval and signatures are done by qualified people in your QMS**. Claude prepares, executes and packages; humans decide.

## Where it sits in the flow
| SDLC phase | GAMP 5 activity | Artefact (in `validation/`) | Gate |
|---|---|---|---|
| 1 Spec | GxP impact assessment, system description, GAMP software category, **user requirements** with ids (`URS-nnn`) linked to spec criteria; Part 11 / Annex 11 applicability | `system.yaml`, `requirements/urs.yaml` | validation-lead + user agree the function is (not) GxP relevant |
| 2 Threat model + UX | **Functional risk assessment** per requirement (ICH Q9: severity × probability × detectability → risk class) — next to STRIDE; data-integrity risks (ALCOA+) | `risk/risk-assessment.yaml` | every URS has a risk class and test rigour |
| 3 Design (+3a prototype) | functional/design specification references (spec, ADRs, contracts), configuration items, supplier/component assessment (open source: risk-based) | links in `urs.yaml`, ADRs | traceability URS → design exists |
| 4 Decomposition | **Test scenarios** per URS (`TS-nnn`), rigour by risk: *high* = scripted with detailed steps, expected results and data checks; *medium* = scripted, fewer steps; *low* = unscripted/exploratory record | `scenarios/TS-nnn-*.yaml` | `pnpm gxp:check` green (coverage + structure) |
| 5 Build | scenarios automated **test-first** with the `gxp` Playwright fixture (`apps/web/e2e/gxp/`) next to the unit tests | `TS-nnn.gxp.spec.ts` | scenario fails before the feature exists, passes after |
| 6 Challenge | red-team also attacks audit trails, signatures and record tampering; validation-lead reviews scenario quality | review report | no open Critical/High |
| 7 Verify | **execution with evidence** against the prod-like stack: `pnpm --filter web e2e:gxp` | `evidence/runs/<run-id>/…` | all scenarios executed; every failure is a deviation |
| 8 PR | the validation package is built and attached to the PR | `packages/<run-id>/` | package verifies (`pnpm gxp:verify`) |
| 9 Release | on staging: **IQ** (installation record: digests, versions, config), **OQ** (functional scenarios), **PQ** (business scenarios with representative data, executed or witnessed by users); package to QA | package for the release | **QA approval and signatures in the QMS** before production |

## Scenario format (single source for automated and manual execution)
```yaml
id: TS-001
title: Landing page identifies the validated system
urs: [URS-001]
risk: high            # high | medium | low (from the risk assessment)
rigour: scripted      # scripted | unscripted
objective: Verify that the landing page shows the system name defined in system.yaml.
preconditions:
  - The prod-like stack is running and healthy.
testData: []          # files under fixtures/ — their SHA-256 is recorded in the evidence
steps:
  - id: S1
    action: Open the landing page.
    expected: The page loads with HTTP 200.
  - id: S2
    action: Read the main heading.
    expected: A level-1 heading is visible.
dataChecks:
  - id: D1
    description: Heading shows the system name
    expected: { equals: "{{system.name}}" }
```
The Playwright spec implements each step with `gxp.step("S1", …)` and each data check with `gxp.check("D1", actual)`; the fixture fills in expected results from the YAML, so the written expectation and the automated one can never differ.

## What is captured per scenario (automatically)
- Per step: action, expected result, actual result, pass/fail, UTC timestamp, a full-page screenshot.
- Per data check: expected vs actual, pass/fail (soft assertions, so testers see every data deviation in one run).
- Video and Playwright trace of the whole scenario; browser, viewport, base URL.
- SHA-256 of every test-data file used; the run id, git commit, tester identity (`GXP_EXECUTED_BY`, defaults to "automation").
- Retries are disabled: the first execution is the record. A failure is never re-run silently; it becomes a deviation.

## The validation package (`pnpm gxp:package`)
`validation/packages/<run-id>/` contains:
1. `index.html` — navigable report: summary, environment (IQ), traceability matrix, every scenario with steps, screenshots, data checks (mismatches highlighted for the tester), video/trace links, deviations, and blank review/approval blocks for the QMS.
2. `traceability-matrix.csv` — URS → risk → scenarios → result.
3. `deviations.csv` — every failed step/check with scenario, expected, actual, timestamp (to be assessed in the QMS deviation process).
4. `manual-test-scripts.html` — printable scripts generated from the same YAML (actual result, pass/fail, initials and date left blank) so any scenario can be re-executed by hand.
5. `environment.json` — IQ record: git commit, image digests, package versions, OS, browser, Node/Python versions, time of execution.
6. `validation-summary-report.md` — draft summary report with the results; conclusions and approval are left to QA.
7. `evidence/…` — all screenshots, videos, traces and step records.
8. `manifest.json` — SHA-256 and size of every file; `pnpm gxp:verify <package>` re-computes it to show nothing was altered. In CI the manifest can additionally be signed (cosign sign-blob).

## Helping testers with data
- `pnpm gxp:check` validates the scenario set before execution: every URS covered, ids unique, every step with an expected result, high-risk requirements scripted, every scenario implemented by a spec.
- Data checks compare what the UI shows with the expected values (and, through Playwright's `request` fixture, with what the API returns), so a mismatch between displayed and stored data is caught and shown side by side.
- Test-data files are hashed at execution, so the package proves which data set was used.

## Rules
- GxP relevance, GAMP category and risk classes are confirmed by the user/QA (decision-gate area `gxp`), never assumed.
- Evidence is generated against the **prod-like** images or staging, never against the dev server.
- Never edit evidence or packages by hand; rebuild them from a new run.
- Use `guardrail-gxp-data-integrity` for every code change in a GxP-relevant function.
- Electronic signatures and approvals are out of scope for automation: the package carries empty blocks for the QMS.
