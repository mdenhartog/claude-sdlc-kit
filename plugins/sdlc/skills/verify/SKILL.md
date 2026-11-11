---
name: verify
description: Phase-7 verification — full test suites, coverage, security scans, dependency audit, cleanup-gate, Playwright on three viewports with axe, Maestro for mobile, GAMP 5 evidence runs, and the web-design-guidelines review.
---
Run phase 7 of `sdlc-flow` with `superpowers:verification-before-completion`. Really run everything and show the outcome; claim nothing you did not run.

0. `node scripts/check.mjs full --reuse` runs steps 1 and 2 below in one go (lint, types, bandit and the tests with coverage per Python project, `pnpm -r typecheck/lint/test`, architecture, documentation and image names) and is skipped when this exact committed tree already passed, for example in the rolling integration run (`node scripts/integrate.mjs status`). Never skip it on a dirty tree. Steps 1 and 2 list what it covers; run the rest (audits, knip, deptry) yourself.
1. Backend: `uv run ruff check .`, `uv run pyright`, `uv run pytest` (coverage threshold), `uv run bandit -q -c pyproject.toml -r app`, `uv run pip-audit`, `uv run deptry .`.
2. Web/mobile: `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `pnpm knip`, `pnpm run audit`; mobile also `pnpm run check:mobile-bundle`.
3. Hooks of both stages: `pre-commit run --all-files` and `pre-commit run --all-files --hook-stage pre-push` (semgrep, gitleaks, hadolint, pyright, eslint, …).
4. `cleanup-gate` (all checks + the manual review).
5. E2E: `docker compose --profile prod-like up -d --build --wait` → `pnpm --filter web e2e` (mobile/tablet/desktop + axe); mobile: Maestro on an emulator when available.
6. GxP-relevant features: `pnpm --filter web e2e:gxp` and `node scripts/gxp/build-package.mjs` (skill `gamp5-validation`).
7. UI review: the skill `web-design-guidelines` on the changed frontend files, and gstack `/design-review` on the changed screens when gstack is installed (report findings; fixes go through frontend-dev with tests).
8. Report: a table check → result → evidence (command + summary). Anything red or not runnable: say so explicitly and do not go to phase 8.
