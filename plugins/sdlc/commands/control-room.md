---
description: "Control Room — run the SDLC unattended on your own machine and decide from your phone in GitHub: every gate is a pull request that says what you decide and what happens next."
argument-hint: "setup | tick | status | doctor"
---

Run the skill `control-room` in mode: $ARGUMENTS (empty = `status`).

- `setup` — walk the user through the bot account, `.sdlc/roles.json` on the default branch, the per-project protection choice, `doctor`, and (on their go) the runner install.
- `tick` — what the runner starts: check gates and questions on the Git host, act on the decisions, continue the flow up to the next gate of the autonomy level, publish the status issue.
- `status` — every feature with its phase and what it waits for, with links.
- `doctor` — who the runner is, the roles file on the default branch, and whether the server enforces reviews.

The user installs the runner themselves (it prints what it creates):
`node <skill folder>/scripts/runner.mjs install --project <project path>` — Task Scheduler on Windows, a systemd user timer (or cron) on Linux, launchd on macOS.
