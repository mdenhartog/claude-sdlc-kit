---
name: git-workflow
description: >
  The kit's Git and parallel-development workflow: trunk-based development, one git worktree per
  unit for parallel agents, one feature branch and one pull request (one CI run) per feature, repair
  rounds per unit after a red CI run, branch naming, conventional commits showing TDD, PR template
  and PR testing with preview environments, merge queue and squash merges, release-please releases
  and safe verification without stash. Use whenever creating branches or worktrees, committing,
  opening or merging PRs, running work in parallel, or releasing.
---

# Git workflow

## Model: trunk-based, one branch and one pull request per feature
- `main` is always releasable and protected. No direct commits (a hook blocks them).
- **Feature branch** `feat/<INT-nnn>/<feature>` (a fix: `fix/<INT-nnn>/<feature>`; the Control Room's `feat/<feature>` counts as one): the only branch that is pushed and gets a pull request. It lives as long as the feature, ideally a few days.
- **Unit branch** `unit/<INT-nnn>/<feature>/<nn>` (unit `U-<feature>-<nn>`, file `docs/plans/<feature>/U-<feature>-<nn>.md`): local only, branched from the feature branch, lands back into it. Never pushed, never a pull request, so never a CI run per unit. Its own `unit/` prefix is needed because git cannot have `feat/INT-003/pdf-export/02` next to `feat/INT-003/pdf-export`. Older unit branches named `feat|fix/<INT-nnn>/<feature>/<nn>` are still recognised.
- Other work: `chore/…`, `docs/…`, the bug agent's `fix/SIG-nnn-<slug>`: one branch and one pull request each.
- `scripts/feature.mjs` makes and names these branches; the names are what `docs/STATUS.md` (skill `status`) reads.

## Building a feature: units land locally, CI runs once

```bash
node scripts/feature.mjs start <feature>         # feat/INT-nnn/<feature> from main + its worktree
node scripts/feature.mjs unit U-<feature>-01     # unit/INT-nnn/<feature>/01 from the feature branch + worktree
# … red → green → refactor in .worktrees/unit/INT-nnn/<feature>/01 (commits with Refs:/Unit: trailers)
node scripts/feature.mjs land U-<feature>-01     # check.mjs unit, merge into the feature branch, remove the
                                                 # worktree and branch, integration run of the feature branch
```

- The next unit starts from the newest feature branch, so it builds on what landed. A unit that no longer merges cleanly is updated in its own worktree (`git rebase <feature branch>`, tests again) and landed again.
- Quality per unit is local and fast: `node scripts/check.mjs unit` (compares with the feature branch) and the rolling integration run of the feature branch in the background (`scripts/integrate.mjs`). No pull request, no push and no CI per unit.
- Pushing the feature branch to back it up is fine: CI starts only for a pull request, and a **draft** pull request runs nothing.

## Working in parallel
- **One worktree per unit** (`feature.mjs unit`, folder `.worktrees/<branch>`, listed in `.gitignore`); the feature branch has its own worktree, where units land. A unit with a worktree is "in progress" on `docs/STATUS.md`; `feature.mjs land` removes it.
- Only units with `Parallel: yes` (no shared files, no dependency) run at the same time, each in its own worktree with its own subagent (`superpowers:dispatching-parallel-agents`). They land one after the other; the main session lands them, not the subagents.
- A shared contract (OpenAPI, protobuf, tokens, `packages/*`) is its own unit and lands first; the units that depend on it branch after it landed. Only a contract that other features need at once goes to `main` in a small pull request of its own.
- Rebase the feature branch on `main` before its pull request is opened; merge commits of landed units stay inside the feature branch (the pull request is squash-merged).

## Commits
- Conventional Commits: `test: …`, `feat: …`, `fix: …`, `refactor: …`, `docs: …`, `chore: …`, `build: …`, `ci: …`. Breaking: `feat!:` + `BREAKING CHANGE:` in the body.
- TDD visible: a `test:` commit (red) before the `feat:`/`fix:` commit (green), or both in one commit that contains the test.
- One logical change per commit; commitlint in pre-commit; signed commits.
- The commit body references the intent of the feature (`Refs: INT-nnn`), so the chain of commits becomes the audit trail. A unit's commits also carry `Unit: U-<feature>-<nn>`, and so does its landing merge. The squash-merge message of the feature's pull request keeps every unit's line (`node scripts/feature.mjs trailers <feature>` prints them), because a `Unit:` trailer on `main` is how the unit is recognised as done.

## Pull requests
- **One pull request per feature**, from the feature branch to `main`, opened in phase 8 when every unit has landed and phase 7 is green (or earlier as a **draft**, which runs no CI). Template (`.github/pull_request_template.md`):
  spec link · ADRs · threat-model delta · units in this PR · test evidence (red→green) · screenshots mobile/tablet/desktop · cleanup-gate report · red-team/review report.
- **PR testing** (CI, once per feature): lint → typecheck → unit → security scans → image build + Trivy → helm lint/kubeconform → Playwright (+ Maestro for mobile) against a **preview** (`docker compose --profile prod-like` in CI or a preview namespace via an Argo CD ApplicationSet).
- **Red CI → repair rounds per unit, one push**: `node scripts/ci-triage.mjs` (GitHub; Bitbucket: `--job <step> --log <file>`) maps every failing job to the unit(s) that caused it, from the files in the failed log and the `Unit:` trailers of the feature's commits. Each round: `feature.mjs unit <id>` (a fresh unit branch from the feature branch) → reproduce the failure as a failing test → fix → `check.mjs unit` → `feature.mjs land <id>`. Independent rounds run in parallel. A failure without a unit is fixed on the feature branch itself. When every round has landed, push the feature branch **once**: that is the next CI run. A unit that is red in two CI runs in a row goes to the user (and to a stronger model, `model-routing`).
- Review: reports from code-reviewer, red-team and security-reviewer + the user's approval.

## Merging
- Branch protection on `main`: required checks, 1 approval, up to date, no force push, signed commits, linear history.
- **Merge queue** on where the plan offers it (organisation repositories; personal accounts have none), **squash merge** as the only method; branch deleted after merge; worktree removed.
- **CI cost**: CI runs for pull requests to `main` only (`branches: [main]`), never for a draft (it starts when the pull request is marked ready for review), so a feature costs one run plus one per round of repairs instead of one per unit; a pull request runs only the jobs its files need (job `changes`, `scripts/ci-changes.mjs`; a skipped job counts as passed, an unknown file or a workflow change runs everything); a merge is not tested a second time on `main`; `main` runs the whole suite every night and by hand (`workflow_dispatch`). The release pull request of release-please is opened with the secret `RELEASE_PLEASE_TOKEN` (fine-grained token, contents and pull requests write) so its CI run starts without anyone approving it; without the secret it falls back to `GITHUB_TOKEN` and each such run waits for "Approve and run".
- **Hooks**: `commit` stage is fast (format, secrets, commit message, architecture); `pre-push` runs the whole-project analysis (pyright, bandit, eslint, tsc, generated docs). While building, `node scripts/check.mjs unit` does the same on the changed files, so nothing waits for the push. The TDD guard judges a unit branch against its feature branch, so tests of units that already landed do not count as this unit's red test.

## Hosting: GitHub or Bitbucket
The model above is host-independent. On **Bitbucket Cloud**: CI in `bitbucket-pipelines.yml` (same steps as the GitHub workflow), branch restrictions on `main` (no direct push, PR required), merge checks (passing builds, minimum approvals, no open tasks), squash as default merge strategy, the PR description template from `docs/pull-request-template.md` set in repository settings, secrets as secured variables, and releases through the manual `release` custom pipeline (`commit-and-tag-version` → tag + CHANGELOG → signed images with SBOM). **Bitbucket Data Center** has no Pipelines: port the same steps to Bamboo or Jenkins. The choice is made in `project-setup` (ADR `source-control`).

## Release
release-please on `main` → release PR with CHANGELOG and SemVer bump → after merge: tag → image build with tag + digest, SBOM, cosign → PR on the GitOps config for **staging** → verification (phase 9) → PR for **production** with the same digest. Rollback = revert of the GitOps PR.

## Verifying safely (no stash accidents)
Never use `git stash`/`reset`/`checkout` to test whether a failure already existed while there is uncommitted work. In order: read the stack trace → `git stash create` + `git diff` (does not touch the working tree) → compare in a separate worktree → if it really must: commit to a scratch branch first.
