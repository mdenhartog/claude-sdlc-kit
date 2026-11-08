---
name: intent
argument-hint: "[what you want, in your own words]"
description: >
  Helps the originator write an intent (phase 0 of the flow) in the standard structure: next id, slug,
  the four sections (what I want, why, how I will know it works, what it must not do), an optional list of
  open questions, a completeness check that asks instead of rewriting, and the confirmation that turns a
  draft into a confirmed intent. Use when the user runs /sdlc:intent, says they want to build or change
  something and no intent exists yet, or when production-signals or the bug agent need an intent written
  with the originator.
---

# Intent (phase 0): `/sdlc:intent`

The intent is the first link of the artefact chain (intent → spec → plan → code + tests → review record → production signal → new intent). It says **what** is wanted and **why**, in the originator's own words. Claude helps to complete the structure; it never rewrites, improves or completes the originator's meaning on their behalf.

## The standard structure (`docs/intent/INT-nnn-<slug>.md`)
```markdown
---
id: INT-007
title: Short name of the intent (max 8 words)
originator: <name or role>
status: draft            # draft → confirmed (only the originator confirms)
date: 2026-11-08
signal: SIG-nnn          # only when a production signal or the bug agent triggered it
---
## What I want
## Why (the problem, who has it, how often)
## How I will know it works
## What it must not do
## Open questions        # optional: questions for the spec phase, written as questions, never as answers
## Original wording      # optional: the originator's own text in their language, kept as written
```

## Procedure
1. **Next id**: the highest `INT-nnn` in `docs/intent/` plus one, three digits; slug from the title (lowercase, hyphens, at most 6 words). Never reuse or renumber an id.
2. **Start from their words**: the text after the command, or ask "What do you want to have, in your own words?". Put it under *What I want* **verbatim** (spelling fixed only when they ask). If it is not in English and the project language is English (project CLAUDE.md), ask the originator to give or approve an English version; keep their own text under *Original wording*. Never translate silently.
3. **Ask for the missing sections** in one round, one short question each, in plain language, and put the answers in as given:
   - *Why*: what goes wrong today, who has the problem, how often, what it costs.
   - *How I will know it works*: what they will see, count or be able to do (observable, not a design).
   - *What it must not do*: limits, things that must not change, data that must not leave, regulations.
   Offer examples of the kind of answer if they are stuck; examples are labelled as examples and never written into the file unless the originator chooses them. A section the originator cannot answer yet is written as `TODO (ask <who>)` and keeps the intent in `draft`.
4. **Check, do not rewrite**. Report these as questions to the originator, not as edits:
   - **One intent, one outcome**: several independent wishes are separate intents (offer to split).
   - **What, not how**: a solution or technology in *What I want* is allowed as a constraint, but ask what the underlying need is.
   - **Observable**: *How I will know it works* can be checked by a person who did not write it.
   - **Who has the problem** is named (a role or a person), not "users".
   - **Triggers**: personal data, money, safety, GxP records, login or external systems named or implied: note them under *Open questions* so phases 1–2 ask about them (`decision-gate`, `threat-model`, `gamp5-validation`).
   - No secrets, tokens or personal data in the file.
5. **Write the file** with `status: draft`, show it, and ask exactly: "Does this say what you mean?" Only a yes from the originator sets `status: confirmed`; if they change something, change that and ask again. Claude never confirms for them.
6. **Hand over**: tell them the id and offer the next step, `/sdlc:feature <name>` (phase 1, spec). The feature's spec carries `intent: INT-nnn` and commits carry `Refs: INT-nnn`. A project with a Control Room records the new feature there (`control-room`).

## Intents that come from elsewhere
- **Production signal** (`production-signals`): write it with the person who owns the problem; fill `signal: SIG-nnn`; the signal file gets `intent: INT-nnn`.
- **Bug agent** (`bug-loop`): the agent drafts the bug intent from the facts of the signal (`origin: bug-agent` in the frontmatter, no personal data); its status stays `draft` until the reproduction exists, and a person confirms it when the bug is outside the contract or the spec gate is open.

## Rules
- The originator owns the text. Claude's own suggestions live only in the conversation or under *Open questions*.
- An intent can be changed until a spec is approved; after that a change is a new intent that references the old one (`supersedes: INT-nnn`).
- Never skip phase 0 for a feature; a bug fix inside the contract may start from the signal alone.
