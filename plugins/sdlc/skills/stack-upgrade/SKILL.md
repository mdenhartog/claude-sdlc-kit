---
name: stack-upgrade
description: >
  Keeps the kit current as the ecosystem moves: compares the libraries behind the templates and guardrails
  with their latest releases, flags new majors, minors and licence changes, proves that the component
  templates still pass every check with the newest versions, rebuilds the affected guardrails, handles new
  libraries and new AWS services, and records what was checked. Use when the user runs /sdlc:update-stack,
  asks to update the libraries or the kit, when a scheduled stack check reports changes, or before
  releasing a new version of the kit.
---

# Stack upgrade (the kit grows with the libraries)

## What is tracked
`plugins/sdlc/guardrails/stack.json`:
- **packages**: every library the templates and guardrails depend on (PyPI and npm) with the version last checked (`known`), the guardrail that covers it, and an optional `constraint` (a deliberate cap with its reason).
- **watch**: pages that change before any package does (AgentCore developer guide, AWS Agent Registry, Bedrock Knowledge Bases, A2A, MCP, Telegram and WhatsApp changelogs), each tied to a guardrail.
- **allowedLicenses**: only free open-source licences (see `THIRD_PARTY.md`).

## Procedure
1. **Check**: `node scripts/check-stack.mjs`. Exit 0 = up to date; exit 10 = something needs a look (a minor or major release, a licence outside the allowed list, or a failed lookup).
2. **Triage each row**:
   - patch: nothing to do except step 4.
   - minor: read the release notes, run step 4; update the guardrail's "Scope & versions" if behaviour changed.
   - **major** (a `0.x` minor counts as major): read the migration guide first (web), list what breaks for the templates and guardrails, then decide: adapt (preferred) or cap with a `constraint` and a reason, and say so to the user.
   - **licence change**: stop. A library outside the allowed list is not added or kept without the user's decision (`THIRD_PARTY.md`).
   - lookup error: retry later; do not guess a version.
3. **Read the `watch` pages** that belong to the guardrails you are about to touch, and compare with the guardrail text: a changed port, protocol, namespace, API name or limit is a finding even when no package changed. Use the web (WebSearch / fetch) and quote the page in the guardrail's Source line.
4. **Prove it**: `node scripts/components-smoketest.mjs` creates a throwaway project, adds every component kind with the **latest** libraries and runs ruff, format, pyright, bandit, pytest (coverage gate), pip-audit, the CDK synth tests and `helm lint`. Then `node --test "scripts/tests/*.test.mjs"` and `node scripts/smoketest.mjs`. Dependencies that conflict are a finding too (for example one library needs an older major of another: split the projects, as MCP servers and agents are).
5. **Fix test-first**: a template that breaks gets a failing test or check that shows the break, then the change (`rebuild-not-patch`: when an API was renamed, rebuild the code, do not add a compatibility branch).
6. **Rebuild the guardrails** that the change touches with `guardrail-author` step 8 (replace old rules, do not append); keep Source lines and dates current; update `deps-map.json` and the catalog when packages appear or disappear.
7. **Record**: `node scripts/check-stack.mjs --write` (sets `known` and `checked`), update `THIRD_PARTY.md` for new or changed licences, bump `plugins/sdlc/.claude-plugin/plugin.json`, regenerate the manual (`node scripts/build-manual.mjs`), commit on a branch and open a PR.
8. **Existing projects** move themselves: `node scripts/components.mjs upgrade` in the project (and Renovate for everything else). Tell the user which guardrail rules changed so they can read the diff.

## New library or service
A dependency that no guardrail covers (dependency-watch hook) or a new AWS capability found through `watch`: first decide with the user whether the kit should support it (`decision-gate`), then `/sdlc:add-guardrail <name>` (research, rules, tests, registration), then `node scripts/check-stack.mjs --add <package> --guardrail <name>` to track it from now on. A new component kind (for example an AgentCore Gateway target or a Browser tool) gets a template in `templates/components/`, a kind in `scripts/lib/components.mjs`, tests, and a step in `components-smoketest.mjs`.

## Scheduling
`.github/workflows/stack-watch.yml` runs the check weekly in the kit repository and opens an issue when something needs a look. A project can do the same for its own components with `/schedule` or a CI cron job that runs `node scripts/components.mjs upgrade` on a branch and opens a pull request when everything stays green.

## Rules
- The check never changes templates or guardrails by itself; a person approves the pull request.
- `--write` is run only after the upgrade is verified, never to silence a warning.
- Nothing is pinned silently: every cap has a reason in `stack.json` and is revisited at the next check.
