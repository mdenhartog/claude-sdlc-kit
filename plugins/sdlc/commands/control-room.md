---
description: Control Room — follow and steer the SDLC from a private claude.ai artifact (approve gates, answer decisions, queue work), and run it unattended on your own machine.
argument-hint: "create | sync | tick | status | doctor"
---

Run the skill `control-room` in mode: $ARGUMENTS (empty = `status`).

- `create` — publish the Control Room for this project (asks for autonomy level and approvers first), write `.sdlc/control-room.json`, first sync.
- `sync` — push the queue to the Control Room and pull decisions back (needs the Artifact tools in this session).
- `tick` — what the runner starts: pull, sync if possible, act on decisions and queued work, continue the flow up to the next gate of the autonomy level, report, sync.
- `status` — pending gates and questions, recent decisions, accepted work, unsynced documents.
- `doctor` — check settings, queue layout, Artifact tools in this session, `claude` on PATH and the runner schedule.

To run it unattended, the user installs the runner on their own machine (it prints what it creates):
`node <skill folder>/scripts/runner.mjs install --project <project path>` — Task Scheduler on Windows, a systemd user timer (or cron) on Linux, launchd on macOS.
