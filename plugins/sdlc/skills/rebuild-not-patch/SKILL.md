---
name: rebuild-not-patch
description: >
  Decision rule for changing existing code: when a function, component, endpoint or guardrail must
  change its contract or behaviour, rebuild it from a new unit spec and new tests and delete the
  old one, instead of bolting on flags, optional parameters or legacy branches. Bug fixes within
  the same contract may be fixed in place with a regression test. Use whenever existing code has
  to change, before editing it.
---

# Rebuild, don't patch

## Decision rule
```
Does existing code have to change?
├─ Behaviour stays the same, it is a bug (the code does not do what the contract says)
│    → systematic-debugging → failing regression test → fix in place → green
├─ Contract/behaviour changes (different input/output/errors/side effects/responsibility)
│    → REBUILD
└─ Internal structure only (refactor), tests stay green unchanged
     → refactor in place
```
In doubt = contract change.

## Rebuild steps
1. **Impact analysis** — who uses this? graphify query (callers/imports) + grep; list all callers.
2. **New unit spec** following `spec-decomposition` (new contract, new criteria). Big change ⇒ through phases 1–3 first (ADR).
3. **New tests** for the new contract — red.
4. **New implementation** next to the old one (a new name when the contract differs) — green.
5. **Migrate callers** to the new unit, each with its own test.
6. **Delete the old unit + old tests** in the same PR. Leave nothing "just in case".
7. Run `cleanup-gate`: no dead code, no unused imports, no orphaned tests.
8. Memory: an ADR with `supersedes` when the contract was documented.

## Forbidden patterns (signs of patching)
- New booleans/flags or optional parameters that switch behaviour (`legacy=True`, `mode="v2"`).
- `if old_behaviour:` branches, `_v2` functions next to `_v1` that both stay.
- A function that starts doing more than its name says.
- Changing tests so they "also" accept the new behaviour.
- Commented-out old code.

## Exception
A public API contract with external consumers: a new version (`/v2`) next to the old one, with an ADR and an end date on which the old one is **deleted**.
