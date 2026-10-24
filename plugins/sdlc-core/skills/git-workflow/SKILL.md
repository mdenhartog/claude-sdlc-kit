---
name: git-workflow
description: >
  The kit's Git and parallel-development workflow: trunk-based development, one git worktree per
  feature/unit for parallel agents, branch naming, conventional commits showing TDD, PR template
  and PR testing with preview environments, merge queue and squash merges, release-please releases
  and safe verification without stash. Use whenever creating branches or worktrees, committing,
  opening or merging PRs, running work in parallel, or releasing.
---

# Git-workflow

## Model: trunk-based
- `main` is altijd releasebaar en beschermd. Geen directe commits (hook blokkeert dit).
- Korte branches: `feat/<feature>-<unit>`, `fix/<issue>`, `chore/…`, `docs/…`; leven ≤ 1–2 dagen.

## Parallel werken
- **Eén worktree per feature/unit** via `superpowers:using-git-worktrees` (map `.worktrees/<branch>`, staat in `.gitignore`).
- Alleen units met `parallel: yes` in het plan (geen gedeelde bestanden, geen afhankelijkheid) lopen tegelijk, elk in een eigen worktree en met een eigen subagent (`superpowers:dispatching-parallel-agents`).
- Gedeelde contracten (OpenAPI, tokens, `packages/*`) eerst in een eigen kleine PR mergen; daarna de units die ervan afhangen.
- Rebase op `main` vóór de PR; nooit merge-commits in feature-branches.

## Commits
- Conventional Commits: `test: …`, `feat: …`, `fix: …`, `refactor: …`, `docs: …`, `chore: …`, `build: …`, `ci: …`. Breaking: `feat!:` + `BREAKING CHANGE:` in de body.
- TDD zichtbaar: `test:` commit (rood) vóór de `feat:`/`fix:` commit (groen), of beide in één commit met de test erin.
- Eén logische wijziging per commit; commitlint in pre-commit; signed commits.

## Pull requests
- Eén PR per feature (of per gedeeld contract). Template (`.github/pull_request_template.md`):
  spec-link · ADR's · threat-model-delta · units in deze PR · testbewijs (rood→groen) · screenshots mobiel/tablet/desktop · cleanup-gate-rapport · red-team/review-rapport.
- **PR-testing** (CI): lint → typecheck → unit → security scans → image build + Trivy → helm lint/kubeconform → Playwright (+ Maestro bij mobiel) tegen **preview** (`docker compose --profile prod-like` in CI of preview-namespace via Argo CD ApplicationSet).
- Review: rapporten van code-reviewer, red-team en security-reviewer + akkoord van de gebruiker.

## Mergen
- Branch protection op `main`: required checks, 1 approval, up-to-date, geen force-push, signed commits, linear history.
- **Merge queue** aan, **squash merge** als enige methode; branch na merge verwijderd; worktree opgeruimd.

## Release
release-please op `main` → release-PR met CHANGELOG en SemVer-bump → na merge: tag → image-build met tag + digest, SBOM, cosign → PR op de GitOps-config voor **staging** → verificatie (fase 9) → PR voor **productie** met hetzelfde digest. Rollback = revert van de GitOps-PR.

## Veilig verifiëren (geen stash-ongelukken)
Nooit `git stash`/`reset`/`checkout` gebruiken om te testen of een fout al bestond terwijl er ongecommit werk is. In volgorde: stacktrace lezen → `git stash create` + `git diff` (raakt working tree niet) → vergelijken in een aparte worktree → als het echt moet: eerst committen op een scratch-branch.
