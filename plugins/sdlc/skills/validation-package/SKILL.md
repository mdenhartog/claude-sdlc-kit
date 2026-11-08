---
name: validation-package
description: Execute the GAMP 5 scenarios against the prod-like stack (or staging) with full evidence capture and build the audit-ready validation package.
argument-hint: "[base URL; default the prod-like stack from .env]"
disable-model-invocation: true
---
Build the validation package (skill `gamp5-validation`). Base URL: $ARGUMENTS (empty = `http://127.0.0.1:<WEB_PORT>` from `.env`).

1. `pnpm gxp:check` — stop on any coverage or structure problem.
2. Make sure the target runs the production images: `docker compose --profile prod-like up -d --build --wait` (local) or the staging URL (release).
3. Execute: `E2E_BASE_URL=<url> pnpm --filter web e2e:gxp` (set `GXP_EXECUTED_BY` to the person witnessing the run when applicable). Never re-run a failed scenario to get a pass; failures are deviations.
4. Build: `pnpm gxp:package` → `validation/packages/<run-id>/`.
5. Verify: `pnpm gxp:verify validation/packages/<run-id>` (all hashes match).
6. Let `validation-lead` review the package and the deviations.
7. Report: run id, scenarios passed/failed, deviations, package path, and that review and approval are pending in the QMS.
