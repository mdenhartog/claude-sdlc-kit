# Validation (GAMP 5)

This folder holds the computerised-system validation material for GxP-relevant functions (skill `gamp5-validation`). Everything is written in English.

| Path | Content | Maintained by |
|---|---|---|
| `system.yaml` | system description, intended use, GAMP software category, Part 11 / Annex 11 applicability | team + QA |
| `requirements/urs.yaml` | user requirements `URS-nnn`, linked to spec criteria, `gxp: true/false` | team (Claude drafts, people approve) |
| `risk/risk-assessment.yaml` | functional risk per requirement (severity × probability × detectability → risk class) and test rigour | team + validation lead |
| `scenarios/TS-nnn-*.yaml` | test scenarios — the single source for automated and manual execution | team |
| `evidence/runs/<run-id>/` | generated evidence per execution (not committed; archived with the package) | automation |
| `packages/<run-id>/` | generated validation packages (not committed; handed to the QMS) | automation |

## Commands

```bash
pnpm gxp:check                                   # coverage and structure of URS, risks and scenarios
docker compose --profile prod-like up -d --build --wait
pnpm --filter web e2e:gxp                        # execute all scenarios with evidence capture
pnpm gxp:package                                 # build validation/packages/<run-id>/
pnpm gxp:verify validation/packages/<run-id>     # re-check every SHA-256 in the manifest
```

Set `E2E_BASE_URL` to run against staging and `GXP_EXECUTED_BY` to record who executed or witnessed the run.

## Boundaries

The package contains everything needed for review, but **review, approval and electronic signatures happen in your QMS by qualified people**. Never edit evidence or a package by hand; create a new run instead.
