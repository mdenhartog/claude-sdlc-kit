---
name: git-workflow
description: >
  The kit's Git and parallel-development workflow: trunk-based development, one git worktree per
  feature/unit for parallel agents, branch naming, conventional commits showing TDD, PR template
  and PR testing with preview environments, merge queue and squash merges, release-please releases
  and safe verification without stash. Use whenever creating branches or worktrees, committing,
  opening or merging PRs, running work in parallel, or releasing.
---

# Git workflow

## Model: trunk-based
- `main` is always releasable and protected. No direct commits (a hook blocks them).
- Short-lived branches: `feat/<INT-nnn>/<feature>/<nn>` (unit `U-<feature>-<nn>`, file `docs/plans/<feature>/U-<feature>-<nn>.md`), `fix/<INT-nnn>/<feature>/<nn>`, `chore/…`, `docs/…`; they live ≤ 1–2 days. The name is what `docs/STATUS.md` (skill `status`) uses to show which unit is being built; a feature branch for a whole feature without units does not appear there.

## Working in parallel
- **One worktree per feature/unit** via `superpowers:using-git-worktrees` (folder `.worktrees/<branch>`, listed in `.gitignore`). A unit with a worktree is "in progress" on `docs/STATUS.md`; remove the worktree after the merge.
- Only units with `Parallel: yes` (no shared files, no dependency) run at the same time, each in its own worktree with its own subagent (`superpowers:dispatching-parallel-agents`).
- Shared contracts (OpenAPI, protobuf, tokens, `packages/*`) are merged first in a small PR of their own; the units that depend on them come after.
- Rebase on `main` before the PR; never merge commits in feature branches.

## Commits
- Conventional Commits: `test: …`, `feat: …`, `fix: …`, `refactor: …`, `docs: …`, `chore: …`, `build: …`, `ci: …`. Breaking: `feat!:` + `BREAKING CHANGE:` in the body.
- TDD visible: a `test:` commit (red) before the `feat:`/`fix:` commit (green), or both in one commit that contains the test.
- One logical change per commit; commitlint in pre-commit; signed commits.
- The commit body references the intent of the feature (`Refs: INT-nnn`), so the chain of commits becomes the audit trail. A unit's commits also carry `Unit: U-<feature>-<nn>`; keep both trailers in the squash-merge message, because a `Unit:` trailer on `main` is how the unit is recognised as done.

## Pull requests
- One PR per feature (or per shared contract). Template (`.github/pull_request_template.md`):
  spec link · ADRs · threat-model delta · units in this PR · test evidence (red→green) · screenshots mobile/tablet/desktop · cleanup-gate report · red-team/review report.
- **PR testing** (CI): lint → typecheck → unit → security scans → image build + Trivy → helm lint/kubeconform → Playwright (+ Maestro for mobile) against a **preview** (`docker compose --profile prod-like` in CI or a preview namespace via an Argo CD ApplicationSet).
- Review: reports from code-reviewer, red-team and security-reviewer + the user's approval.

## Merging
- Branch protection on `main`: required checks, 1 approval, up to date, no force push, signed commits, linear history.
- **Merge queue** on where the plan offers it (organisation repositories; personal accounts have none), **squash merge** as the only method; branch deleted after merge; worktree removed.
- **CI cost**: a pull request runs only the jobs its files need (job `changes`, `scripts/ci-changes.mjs`; a skipped job counts as passed, an unknown file or a workflow change runs everything); a merge is not tested a second time on `main`; `main` runs the whole suite every night and by hand (`workflow_dispatch`). The release pull request of release-please is opened with the secret `RELEASE_PLEASE_TOKEN` (fine-grained token, contents and pull requests write) so its CI run starts without anyone approving it; without the secret it falls back to `GITHUB_TOKEN` and each such run waits for "Approve and run".
- **Hooks**: `commit` stage is fast (format, secrets, commit message, architecture); `pre-push` runs the whole-project analysis (pyright, bandit, eslint, tsc, generated docs). While building, `node scripts/check.mjs unit` does the same on the changed files, so nothing waits for the push.

## Hosting: GitHub or Bitbucket
The model above is host-independent. On **Bitbucket Cloud**: CI in `bitbucket-pipelines.yml` (same steps as the GitHub workflow), branch restrictions on `main` (no direct push, PR required), merge checks (passing builds, minimum approvals, no open tasks), squash as default merge strategy, the PR description template from `docs/pull-request-template.md` set in repository settings, secrets as secured variables, and releases through the manual `release` custom pipeline (`commit-and-tag-version` → tag + CHANGELOG → signed images with SBOM). **Bitbucket Data Center** has no Pipelines: port the same steps to Bamboo or Jenkins. The choice is made in `project-setup` (ADR `source-control`).

## Release
release-please on `main` → release PR with CHANGELOG and SemVer bump → after merge: tag → image build with tag + digest, SBOM, cosign → PR on the GitOps config for **staging** → verification (phase 9) → PR for **production** with the same digest. Rollback = revert of the GitOps PR.

## Verifying safely (no stash accidents)
Never use `git stash`/`reset`/`checkout` to test whether a failure already existed while there is uncommitted work. In order: read the stack trace → `git stash create` + `git diff` (does not touch the working tree) → compare in a separate worktree → if it really must: commit to a scratch branch first.
