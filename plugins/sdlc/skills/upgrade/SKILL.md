---
name: upgrade
description: Bring a project made with an older kit version up to the newest kit - new tooling scripts, merged settings and rules, Git hooks and the plugin hooks. Use when the user asks to update, upgrade or migrate a project to the latest kit, when a kit skill refers to a script or file the project does not have, or when `.sdlc/project.json` shows an older kitVersion than the kit.
argument-hint: "[path of the kit folder; empty = ask]"
---
Upgrade this project to the newest kit: $ARGUMENTS

The tool is `scripts/upgrade-project.mjs` in the **kit** folder (a clone of claude-sdlc-kit), not in the project. It is a dry run unless `--apply` is given, never touches project code, docs or specs, and never overwrites a file the project changed. The one exception to "never touches docs" is the plans: a plan in one file (`docs/plans/<feature>.md`) is split into the folder `docs/plans/<feature>/` with `index.md` and one file per unit (`>  split` in the dry run), so builders read only their own unit. A feature that already has a folder is left alone.

1. Find the kit folder: the argument, else ask. Bring it up to date with `git -C <kit> pull`. Read `.sdlc/project.json` in the project for its `kitVersion`.
2. Dry run: `node <kit>/scripts/upgrade-project.mjs --project .`. Explain the result in plain words: files added (`+`), replaced because the project never changed them (`~`), merged (`.gitignore`, `package.json` scripts, `.claude/settings.json`, `CLAUDE.md`) and kept because the project changed them (`!`).
3. Ask the user before applying. The project must be committed; the tool then works on the branch `chore/kit-<version>`.
4. Apply: `node <kit>/scripts/upgrade-project.mjs --project . --apply`. It also runs `pre-commit install` for the Git hooks, except in a project that installs its own hooks (a `pre-commit`, `commit-msg` or `pre-push` hook not written by pre-commit, e.g. from `npm run setup`): those are left as they are, and the project's own set-up is rerun when it needs the new hooks.
5. For every kept file, compare `.sdlc/upgrade/<version>/<path>` with the project's file, merge the kit changes that still apply, and delete the folder when done (a kept `.github/workflows/ci.yml` matters most: it decides when CI runs). For every `?` note about `CLAUDE.md`, make the change by hand; the notes about features in progress are for step 9.
6. The plugin hooks (TDD guard, git guard, stop check, status refresh) belong to the sdlc plugin, not to the project: run `claude plugin marketplace update claude-sdlc-kit` and `claude plugin update sdlc@claude-sdlc-kit` (or `/plugin`; the tool does it with `--update-plugin`) and restart Claude Code so they are active.
7. Architecture: a project without `docs/architecture/model.json` gets a draft from its folders (`enforce: "warn"`). Complete and approve it with `/sdlc:architecture baseline` (responsibilities, owned data, the real dependencies); then the check switches to `block`.
8. Check: `node scripts/status.mjs`, `node scripts/docs.mjs check`, `node scripts/architecture.mjs check` and `/sdlc:verify`; then commit `chore: upgrade to claude-sdlc-kit <version>` and open a pull request as for any change. Merge it before restarting a build, so the feature branches start from the upgraded `main`.
9. **Features in progress** (the `?` notes "is being built with a branch per unit", from kit 0.6 and older: a pull request and a CI run per unit). The upgrade never touches branches. Restart each build with `/sdlc:feature <feature>`: in phase 5 it runs `node scripts/feature.mjs start <feature>`, which moves the unit branches `feat/<INT-nnn>/<feature>/<nn>` to `unit/<INT-nnn>/<feature>/<nn>` (worktrees follow; a unit only on the remote gets a local branch; a unit already on `main` is left alone) and creates the feature branch. Units in progress continue with `feature.mjs unit` and land with `feature.mjs land`; from then on there is no CI per unit. The remote's old unit branches and their pull requests block pushing the feature branch: **ask the user**, then `node scripts/feature.mjs start <feature> --close-old-prs` closes those pull requests and deletes the branches (their work is already in the local `unit/` branches).

## What is kept current

The list is `templates/upgrade-manifest.json` in the kit: the tooling in `scripts/`, `.claude/rules/`, the markdown, commit and semgrep configuration, `.pre-commit-config.yaml` and the GitHub workflows the project already has. Whether a file is "unchanged" is decided by the hash the kit recorded in `.sdlc/kit-files.json` (or, for projects from before that file existed, the file in the scaffold commit). A project that has neither gets every differing file kept.

## When the upgrade needs a decision

A new kit version can need a choice that cannot be merged mechanically (a new component, a changed convention). Raise it with the skill `decision-gate` and record it as an ADR; never decide silently.
