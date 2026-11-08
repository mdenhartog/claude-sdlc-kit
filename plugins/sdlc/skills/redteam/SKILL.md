---
name: redteam
description: Run a red-vs-blue round on the current branch or a unit — red-team, security-reviewer and code-reviewer attack in parallel, findings become failing tests, the developer fixes them test-first (max 3 rounds).
argument-hint: "[unit id or branch; default the current branch]"
disable-model-invocation: true
---
Run part B of the skill `adversarial-review` on: $ARGUMENTS (empty = the current branch)

1. Make sure the local stack is running (`docker compose --profile prod-like up -d`) when dynamic tests are needed.
2. Start `red-team`, `security-reviewer` (skill) and `code-reviewer` in parallel; only local/staging as the target.
3. Collect the findings; every valid finding → a failing test → a fix by the matching dev agent (backend-dev/frontend-dev/mobile-dev/platform-engineer).
4. Repeat until no Critical/High is open, at most 3 rounds; then a `moderator` decision.
5. Write the report into the PR description (section "Challenge").
