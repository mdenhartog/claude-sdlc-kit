# claude-sdlc-kit — working on the kit itself

## Language
**Everything in this repository is written in English and stays English**: skills, guardrails, agents, commands, hook messages, templates and every file the scaffolder generates, README and manual, GAMP 5 validation material, commit messages and PR descriptions. The person using the kit may talk to Claude in another language; the artefacts are still English.

## Rules
- Only free open-source dependencies with a verified licence (see `THIRD_PARTY.md`).
- New guardrails follow `plugins/sdlc/skills/guardrail-author` and are registered in `plugins/sdlc/guardrails/catalog.md` and `deps-map.json`.
- PowerShell scripts stay ASCII-only (Windows PowerShell 5.1 reads BOM-less files as ANSI) and must not abort on native stderr output.
- Template files use LF line endings and end with a newline (pre-commit `end-of-file-fixer` runs in generated projects).
- After changing the template, scaffolder or hooks: run `node --test "plugins/sdlc/hooks/tests/*.test.mjs"` and `.\scripts\smoketest.ps1`; regenerate the manual with `node scripts/build-manual.mjs`.
