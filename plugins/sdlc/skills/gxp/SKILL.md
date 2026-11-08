---
name: gxp
description: Start or continue the GAMP 5 validation track for a feature — GxP impact, URS, risk assessment, test scenarios, automated evidence runs.
argument-hint: "<feature>"
disable-model-invocation: true
---
Run the skill `gamp5-validation` for the feature: $ARGUMENTS

1. Recall ADRs in area `gxp` and read `validation/system.yaml`. If `validation/` does not exist, offer to add it (the scaffolder's `--gxp` option, or copy `templates/optional/gxp` from the kit) and stop until the user agrees.
2. GxP impact: ask through the `decision-gate` whether the feature is GxP relevant and which records it touches (the user/QA confirms; never assume).
3. Requirements: derive `URS-nnn` items from the spec criteria into `validation/requirements/urs.yaml` (English, testable, unique ids, `gxp: true/false`).
4. Risk: fill `validation/risk/risk-assessment.yaml` per URS; let `validation-lead` and `security-architect` review it.
5. Scenarios: write `validation/scenarios/TS-nnn-*.yaml` with rigour by risk; run `pnpm gxp:check`.
6. Automate each scenario test-first in `apps/web/e2e/gxp/TS-nnn.gxp.spec.ts` with the `gxp` fixture.
7. Report: requirements, risk classes, scenarios, what is automated, and the next step (`/sdlc:validation-package` after verify).
