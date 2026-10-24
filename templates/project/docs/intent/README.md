# Intent

One file per intent, `INT-nnn-<slug>.md`, written by the originator in their own words — the first link of the artefact chain (intent → spec → plan → code + tests → review record → production signal → new intent). Claude may help complete the template but never rewrites the intent.

```markdown
---
id: INT-001
originator: <name or role>
signal: SIG-nnn        # only when a production signal triggered it
date: YYYY-MM-DD
---
## What I want
## Why (the problem, who has it, how often)
## How I will know it works
## What it must not do
```
