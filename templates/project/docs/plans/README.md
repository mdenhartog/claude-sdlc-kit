# Plans

One folder per feature, written in phase 4 by the skill `spec-decomposition`:

```text
docs/plans/<feature>/
  index.md              order, dependencies and which units can run in parallel
  U-<feature>-01.md     one unit: contract, files, guardrails and criteria
  U-<feature>-02.md
```

A builder, reviewer or tester reads only its own unit file, and the small `index.md` when it needs the dependencies. The build status (`docs/STATUS.md`) reads both. A plan in a single file `docs/plans/<feature>.md` from an older kit version is still read; `/sdlc:upgrade` splits it into this layout.

A unit that turns out not to be needed is closed in its own file, not deleted: `status: closed` and `closed: <date>` in its front matter and a `> **Closed, not needed (<date>).** <reason>` line under its title. The build status then counts it toward completion and shows it as closed; a `Unit:` trailer still wins and shows it as done.
