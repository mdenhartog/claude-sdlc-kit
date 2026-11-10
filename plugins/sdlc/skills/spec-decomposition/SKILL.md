---
name: spec-decomposition
description: >
  Breaks an approved spec into epics, features and small single-responsibility units, each with
  Given/When/Then acceptance criteria that map 1-to-1 to tests, the files it touches, its
  dependencies and whether it can be built in parallel. Use in phase 4 of the SDLC, before
  writing a plan or any code, and whenever a unit turns out too big during building.
---

# Spec decomposition

## Levels
**Epic** (user goal) → **Feature** (deliverable piece with its own PR) → **Unit** (one function/component/endpoint with one responsibility, buildable in ≤ ~2 hours of TDD).

## A good unit
- Does exactly one thing; the name says what (`calculate_invoice_total`, `InvoiceTotalCard`), no "and".
- Has a **contract**: input, output, errors, side effects — written down explicitly.
- Has 3–10 acceptance criteria in Given/When/Then, spread over: happy path, errors, edge cases, security (from the threat model), a11y (for UI).
- Every criterion becomes one (or a few) test(s) with the same name: `test_given_x_when_y_then_z`.
- Belongs to exactly one component of `docs/architecture/model.json`, and all its files are in that component's folders. Work in two components is two units.
- Touches a limited, named set of files.

## Way of working
1. Read the spec, the threat model, the ADRs (via app-memory, relevant items only), the placement table of the design and the architecture model, and, if present, the prototype hand-off.
2. Split along the placement: per component that the design assigned a responsibility to, contract first (OpenAPI, AsyncAPI, MCP tools), then the units of the owning component, then its consumers (API client, frontend, mobile, agents), then the e2e journey. A responsibility without a placement ⇒ back to phase 3, not a guess.
3. Determine dependencies; units without shared files and without needing each other's result get `parallel: yes`.
4. Mark per unit which guardrails apply.
5. Let `qa-strategist` challenge testability and criteria coverage.
6. Write the result to `docs/plans/<feature>.md` in the format below and hand it to `superpowers:writing-plans`.

## Format of the plan file
`docs/plans/<feature>.md` starts with front matter, which the build status (`docs/STATUS.md`, skill `status`) reads:

```markdown
---
intent: INT-003
feature: pdf-export
title: PDF export
---
```

Unit ids are `U-<feature>-<nn>`; the branch for a unit is `feat/<INT-nnn>/<feature>/<nn>` (see `git-workflow`).

## Format per unit
```markdown
### U-<feature>-<nn>: <name>
- Component: <id from docs/architecture/model.json>
- Layer: backend | web | mobile | infra
- Contract: <signature / endpoint / props>
- Files: <paths>
- Depends on: <unit ids or —>
- Parallel: yes | no
- Guardrails: guardrail-fastapi, guardrail-pytest, …
- Criteria:
  1. Given … When … Then …   (type: happy | error | edge | security | a11y)
```

## Signals that a unit is too big
More than 10 criteria · more than ~5 files · files in more than one component · "and" in the name · several reasons to change · more than 2 hours while building. ⇒ Split again, update the plan.
