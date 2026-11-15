---
name: status
description: Show what is being built right now, split intent, feature and unit with the TDD stage and the worktree of each unit. Use when the user asks what is in progress, what is done, what is next or where a feature stands, and at the start of every session.
argument-hint: "[intent id or feature name; empty = everything]"
---
Run the build status for: $ARGUMENTS

The page is derived from the repository and is never typed by hand: `docs/intent`, `docs/plans`, git worktrees and branches, the TDD commits on each branch, `Unit:` trailers on `main` and pull requests.

1. Run `node scripts/status.mjs` (it writes `docs/STATUS.md` in the main worktree and prints a one-line summary). Without the script, say the project predates the status page and offer to copy it from the kit.
2. Read `docs/STATUS.md` and answer from it: what is **building now** (unit, stage, worktree), what **waits for the user** (open pull requests), then the split per intent and feature. Filter on the argument when one is given.
3. If something looks wrong (a branch without a planned unit, a unit with a branch but no plan, no `Unit:` trailer on a merged unit), say so and fix the cause: the plan, the branch name or the commit trailer. Never edit `docs/STATUS.md` by hand.

## How a unit gets its status

| Status | Evidence in the repository |
|---|---|
| todo | in the plan, dependencies done, no branch yet |
| waiting | a dependency (`Depends on:`) is not done |
| in progress | a branch `feat/INT-nnn/<feature>/<nn>` exists, usually with a worktree in `.worktrees/` |
| in review | its pull request is open and not a draft |
| done | its pull request is merged, or `Unit: U-<feature>-<nn>` is on `main` |

The TDD stage comes from the commit subjects on the branch: `test:` is red, `feat:` or `fix:` is green, `refactor:` is refactor, and a new `test:` starts the next cycle.

## Conventions the page depends on

- Branch `feat|fix/<INT-nnn>/<feature>/<nn>` is unit `U-<feature>-<nn>` of the plan `docs/plans/<feature>/` (file `U-<feature>-<nn>.md`; see `git-workflow`). A plan in one file `docs/plans/<feature>.md` is still read.
- `docs/plans/<feature>/index.md` has front matter `intent: INT-nnn` and `feature: <feature>`; the title is its H1 (see `spec-decomposition`). Each unit file starts with `# U-<feature>-<nn>: <name>` and lists `Layer`, `Depends on` and `Parallel`.
- Every commit has the trailers `Refs: INT-nnn` and `Unit: U-<feature>-<nn>`, and the squash-merge message keeps them.

## When it refreshes

The sdlc plugin hook `status-refresh` runs `scripts/status.mjs` after `git worktree|branch|commit|merge|rebase|switch|checkout|push|pull` and `gh pr` commands and when Claude stops. Switch it off with an empty file `.sdlc/status-refresh-off`. The Control Room adds the same tables to the status issue, so they are readable on a phone.
