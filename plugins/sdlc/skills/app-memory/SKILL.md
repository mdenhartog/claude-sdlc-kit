---
name: app-memory
description: >
  Token-efficient project memory for decisions and knowledge about the app being built: a small
  index plus one file per ADR, component and domain topic, loaded on demand instead of a large
  CLAUDE.md. Covers recall (find and read only the 1-3 relevant items), write (new ADR + index
  line), supersede (decisions change by replacement, old ones archived) and audits of size and
  consistency. Use at the start of every task to recall, after every decision to write, and when
  the user asks what was decided or why.
---

# App memory

## Structure in the project
```
CLAUDE.md                    # ≤ 60 lines: stack, active guardrails (names), loading rules, pointer to the index
apps/web/CLAUDE.md · apps/mobile/CLAUDE.md · backend/CLAUDE.md   # small, loaded only when working in that folder
.claude/rules/*.md           # rules with `paths:` frontmatter, loaded only for matching files
docs/memory/
  index.md                   # one line per item, no content
  decisions/ADR-NNNN-<slug>.md
  components/<component>.md
  domain/<topic>.md
  archive/                   # superseded items; NOT in the index
```

## Index line (exactly this format)
```
- ADR-0007 · IdP: Keycloak self-hosted · area:identity · tags:auth,sso · decisions/ADR-0007-idp-keycloak.md
```

## ADR format
```markdown
---
id: ADR-0007
title: IdP: Keycloak self-hosted
status: accepted        # proposed | accepted | deferred | superseded
area: identity
tags: [auth, sso]
date: 2026-10-24
supersedes: ADR-0003    # optional
guardrails: [guardrail-oauth2-oidc, guardrail-jwt, guardrail-keycloak]
---
## Context        (2–5 sentences)
## Decision       (1–3 sentences)
## Consequences   (list: security, cost, work)
## Alternatives   (one line per rejected option + reason)
```
Component file: contract, dependencies, active guardrails, open points. Domain file: business terms and rules.

## Recall (on every task)
1. Read `docs/memory/index.md` (small).
2. Pick at most 3 relevant items by `area`/`tags`/title; or use a graphify query when the index is large.
3. Read only those files. **Never load the whole folder.**

## Write
- After every decision (decision-gate, round table, user): a new ADR with the next number + an index line.
- After a new or changed component: update the component file (its contract drives rebuild-not-patch).
- Short and factual; no conversation transcripts.

## Supersede (changing decisions)
New ADR with `supersedes: ADR-xxxx` → the old ADR gets `status: superseded` and moves to `archive/` → remove the old item's index line. Never rewrite the content of an accepted ADR.

## Audit (`/sdlc:memory-audit`)
- Root CLAUDE.md ≤ 60 lines; the index only contains existing, non-archived items.
- No two valid ADRs with contradicting decisions in the same area.
- Paths and names mentioned in memory items still exist in the code (otherwise: update or archive the item).
- Report findings; change things only after the user agrees.
