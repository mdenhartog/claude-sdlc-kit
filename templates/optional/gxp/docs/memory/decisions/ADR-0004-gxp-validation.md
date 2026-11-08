---
id: ADR-0004
title: GxP validation approach: GAMP 5 track with automated evidence
status: accepted
area: gxp
tags: [gamp5, validation, evidence]
date: {{DATE}}
guardrails: [guardrail-gxp-data-integrity]
---
## Context

The system supports GxP-regulated processes and must be validated following GAMP 5 (Second Edition), with 21 CFR Part 11 and EU Annex 11 in scope (see `validation/system.yaml`).

## Decision

GxP-relevant functions follow the `gamp5-validation` track: requirements in `validation/requirements/urs.yaml`, a functional risk assessment that sets test rigour, scenarios in `validation/scenarios/` executed by Playwright with evidence capture, and a validation package with a SHA-256 manifest per run. Review, approval and signatures happen in the QMS.

## Consequences

- Every GxP requirement is traced to at least one scenario (`pnpm gxp:check` in CI).
- Evidence is generated only against production images (prod-like or staging); retries are disabled.
- Packages and evidence are archived in the QMS, not in Git.

## Alternatives

- Manual test scripts only — rejected: slow, error-prone and hard to reproduce.
- Automated tests without a structured package — rejected: not auditable.
