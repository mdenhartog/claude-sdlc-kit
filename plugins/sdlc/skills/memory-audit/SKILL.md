---
name: memory-audit
description: Audit the app memory — CLAUDE.md size, index consistency, duplicate or conflicting ADRs, stale references to code, expiring accepted risks — and propose fixes.
disable-model-invocation: true
---
Run the audit from the skill `app-memory`:

1. Count the lines of the root `CLAUDE.md` (max. 60) and the folder `CLAUDE.md` files.
2. Check that every line in `docs/memory/index.md` points to an existing, non-archived file and that every file in `decisions/`, `components/`, `domain/` is in the index.
3. Look for valid ADRs in the same `area` with contradicting decisions, and ADRs with `status: superseded` that are still outside `archive/`.
4. Check that paths and names mentioned in memory items still exist in the code (grep/graphify).
5. List accepted risks in `.sdlc/accepted-advisories.json` that expire within 7 days.
6. Report the findings and a proposal per finding. Change things only after approval.
