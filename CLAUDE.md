# claude-sdlc-kit — working on the kit itself

## Language
**Everything in this repository is written in English and stays English**: skills, guardrails, agents, commands, hook messages, templates and every file the scaffolder generates, README and manual, GAMP 5 validation material, commit messages and PR descriptions. The person using the kit may talk to Claude in another language; the artefacts are still English.

## Rules
- Only free open-source dependencies with a verified licence (see `THIRD_PARTY.md`).
- New guardrails follow `plugins/sdlc/skills/guardrail-author` and are registered in `plugins/sdlc/guardrails/catalog.md` and `deps-map.json`.
- **Cross-platform (Windows, Linux, macOS)**: kit scripts are Node ESM in `scripts/*.mjs` and start tools through `scripts/lib/kit.mjs` `run()` with argument arrays (never a shell string, never `shell: true`); paths via `node:path`; no PowerShell- or bash-only scripts. Skills that show shell commands use bash (the Bash tool is Git Bash on Windows).
- Generated projects follow the same rule: project scripts are Node, CI runs on Ubuntu, pre-commit hooks call tools directly.
- **Markdown is always lint-clean**: every `.md` file in the kit templates and every one the scaffolder or a skill generates must pass markdownlint with `templates/project/.markdownlint-cli2.jsonc` (blank lines around headings, lists, tables and fences; language on every fence). Generated projects enforce it in pre-commit, CI (GitHub and Bitbucket), the stop-check and a scaffolder `--fix` step before the first commit. Check templates with `npx markdownlint-cli2 --config templates/project/.markdownlint-cli2.jsonc "templates/**/*.md"`.
- Template files use LF line endings and end with a newline (pre-commit `end-of-file-fixer` runs in generated projects).
- **Libraries are never pinned in templates**: components and projects resolve the latest compatible versions with `uv add` / `pnpm add`; the kit tracks them in `plugins/sdlc/guardrails/stack.json`. After changing a component template (`templates/components/`) or a library-dependent guardrail run `node scripts/components-smoketest.mjs`; to move the kit to newer libraries use `/sdlc:update-stack` (skill `stack-upgrade`, `node scripts/check-stack.mjs`).
- After changing the template, scaffolder or hooks: run `node --test "plugins/sdlc/hooks/tests/*.test.mjs" "scripts/tests/*.test.mjs" "plugins/sdlc/skills/control-room/scripts/*.test.mjs"` and `node scripts/smoketest.mjs` (on Windows and, for script changes, also in Linux: `node scripts/linux-smoketest.mjs`); regenerate the manual with `node scripts/build-manual.mjs`.
