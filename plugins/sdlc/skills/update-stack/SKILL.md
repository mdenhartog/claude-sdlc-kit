---
name: update-stack
description: Check the libraries and AWS services behind the kit's templates and guardrails against their latest releases, prove the templates still work with them, and rebuild the guardrails that changed.
argument-hint: "[package or guardrail; empty = everything]"
disable-model-invocation: true
---
Run the skill `stack-upgrade` for: $ARGUMENTS

1. In the kit repository: `node scripts/check-stack.mjs`. Show the table; exit 10 means something needs a look.
2. Triage each changed row per the skill (patch / minor / major / licence / error); read release notes and migration guides on the web for minor and major changes; read the `watch` pages for the guardrails involved.
3. `node scripts/components-smoketest.mjs`, then `node --test "plugins/sdlc/hooks/tests/*.test.mjs" "scripts/tests/*.test.mjs" "plugins/sdlc/skills/control-room/scripts/*.test.mjs"` and `node scripts/smoketest.mjs`. Fix breaks test-first.
4. Rebuild affected guardrails (`guardrail-author` step 8), update `deps-map.json`, `THIRD_PARTY.md`, the catalog, bump `plugin.json`, `node scripts/check-stack.mjs --write`, `node scripts/build-manual.mjs`.
5. Open a branch and a pull request on the kit repository with: what changed, what broke and how it was fixed, which guardrail rules changed, and any cap with its reason.

In a **project** (not the kit): run `node scripts/components.mjs upgrade` instead; it re-locks every component to the latest compatible versions, runs every check and reports what failed.
