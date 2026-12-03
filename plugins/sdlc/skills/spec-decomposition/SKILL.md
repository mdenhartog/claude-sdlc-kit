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
6. Write the result as a plan folder `docs/plans/<feature>/` (an `index.md` plus one file per unit, formats below) and hand it to `superpowers:writing-plans`. Write the unit files first, then the index from them.

## Why a folder
A builder, reviewer or tester needs one unit, not the whole plan. With one file per unit an agent reads about one unit (a few hundred tokens) plus, when it needs the dependencies, the small index, instead of every unit of the feature. **Never read other units' files** unless the index says they are a dependency of yours.

```text
docs/plans/<feature>/
  index.md              what, in which order, what can run in parallel
  U-<feature>-01.md     one unit: contract, files, guardrails, criteria
  U-<feature>-02.md
```

## Format of `index.md`
Front matter that the build status (`docs/STATUS.md`, skill `status`) reads. No `title:` in it: the H1 is the title (markdownlint counts a front matter title as a second H1). When one feature builds several intents, keep `intent:` for the main one and add `intents: [INT-002, INT-003]`: the feature is then listed, and counted done, under each of them.

````markdown
---
intent: INT-003
feature: pdf-export
spec: docs/specs/pdf-export.md
---

# PDF export

## Units

| Unit | Name | Layer | Depends on | Parallel | Wave |
|---|---|---|---|---|---|
| [U-pdf-export-01](U-pdf-export-01.md) | Invoice template | backend | — | yes | 1 |
| [U-pdf-export-02](U-pdf-export-02.md) | Renderer | backend | U-pdf-export-01 | no | 2 |

## Build order

1. Wave 1 — in parallel: U-pdf-export-01
2. Wave 2 (after wave 1) — one at a time: U-pdf-export-02

## Placement

The placement table of the design (skill `architecture`).
````

A wave is a set of units whose dependencies are all in earlier waves; the units of one wave with `Parallel: yes` run at the same time, each in its own worktree. The table repeats `Layer`, `Depends on` and `Parallel` of the unit files: the unit file is the source, so change it there and in the table together.

Unit ids are `U-<feature>-<nn>`; the branch for a unit is `unit/<INT-nnn>/<feature>/<nn>`, made from the feature branch `feat/<INT-nnn>/<feature>` by `node scripts/feature.mjs unit U-<feature>-<nn>` (see `git-workflow`). Units land in the feature branch; the feature has one pull request, so CI runs once per feature, not per unit.

## Format of a unit file
`docs/plans/<feature>/U-<feature>-<nn>.md`:

````markdown
---
intent: INT-003
feature: pdf-export
---

# U-pdf-export-01: <name>

- Component: <id from docs/architecture/model.json>
- Layer: backend | web | mobile | infra
- Contract: <signature / endpoint / props>
- Files: <paths>
- Depends on: <unit ids or —>
- Parallel: yes | no
- Guardrails: guardrail-fastapi, guardrail-pytest, …
- Criteria:
  1. Given … When … Then …   (type: happy | error | edge | security | a11y)
````

A unit file is self-contained for the builder: nothing it needs may live only in the index.

## Closing a unit that is not needed
When a unit turns out not to be needed (a spike or an earlier unit made it unnecessary), close it in its unit file instead of deleting it, so the plan keeps the reason. Add `status: closed` and the date to the front matter, and the reason in one line under the title:

````markdown
---
intent: INT-003
feature: pdf-export
status: closed
closed: 2026-11-30
---

# U-pdf-export-04: <name>

> **Closed, not needed (30 Nov 2026).** <reason, and where the evidence is>
````

The build status reads `status: closed` (and also the `> **Closed, …**` line on its own): the unit counts toward the feature's completion, shows as closed and no longer blocks the units that depend on it. Mark it closed in the index table too (for example `closed` in its Wave column). A unit that was built after all keeps its `Unit:` trailer, which wins: it shows as done. Never land an empty commit with a trailer to make a closed unit look done.

## Older plans
A plan in one file (`docs/plans/<feature>.md`, a `### U-…` section per unit) is still read by the status page. `/sdlc:upgrade` splits such plans into the folder layout above; do the same by hand when a unit of an old plan is built.

## Signals that a unit is too big
More than 10 criteria · more than ~5 files · files in more than one component · "and" in the name · several reasons to change · more than 2 hours while building. ⇒ Split again, update the plan.
