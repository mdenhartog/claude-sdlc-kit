# Headless SDLC runs with a Control Room artifact

> **Superseded on 2026-10-24** by [`control-room-round-table.md`](control-room-round-table.md) (ADR-CR-002): decisions now live on the Git host as pull requests and issues; the artifact is no longer a decision surface. The record below is kept for history.

Status: **built (steps 0–4 and 6 of §6), 2026-10-24** — skill `control-room`, command `/sdlc:control-room`. Step 5 (remote tools and the Ask tab) is not built yet. The sections below the decision record are the original proposal, kept for context.

## Decision record (2026-10-24)
| Question | Decision |
|---|---|
| Where the runner lives | **Only on the user's own machine**: `runner.mjs install` creates a Task Scheduler task (Windows), a systemd user timer or cron entry (Linux) or a launchd agent (macOS); every tick is one `claude -p "/sdlc:control-room tick"` with a tool allowlist, a turn limit and a lock. No cloud routine, no GitHub Actions runner. |
| Autonomy | **Level 2** by default: phases 4–7 run on their own when green; spec, threat model, design/prototype, PR merge, staging and production stop at a gate. |
| Who approves | **The owner plus named people**: approvers for ordinary gates, questions and queued work; **production: owner only; GxP: owner or QA**. Enforced by db rules (`votes/{self}`, owner-only shared state) and again by `queue.mjs apply`. |
| Notifications | **Push only** (PushNotification). |
| Spike result | Headless `claude -p` has **no Artifact/ArtifactData tools** (only PushNotification). So every runner writes a repo-local queue (`.sdlc/control-room/`), and any session that has the Artifact tools syncs it with the Control Room. Whether a scheduled Claude Desktop task has those tools is checked by `/sdlc:control-room doctor` in its first run (creating a test task from here was not permitted). |
| Verified | Control Room published with the rules; batch sync of features, runs, gates and questions; a Contributor cannot write shared state or vote under another id; a Viewer reads nothing. |


## 1. Goal
Run the kit's SDLC (largely) unattended, and follow and steer it from **one place**: a private claude.ai artifact — the *Control Room* — that you open in Claude Desktop, the browser or on your phone. Claude Code does the work and feeds the Control Room; you react there (approve gates, answer decision-gate questions, comment, start work), also remotely.

## 2. What it looks like for you
1. You open the Control Room (pinned in the Claude Desktop sidebar).
2. **Pipeline** shows each feature on the phase strip (spec → threat model → design/prototype → units → build → challenge → verify → PR → release) with live status.
3. **Inbox** shows what waits for you:
   - *Gate approvals* — summary, evidence links (spec, prototype, test report, PR), buttons **Approve / Request changes**, a comment field.
   - *Decision questions* from the decision-gate — the options with the recommendation first, consequences, one click to choose.
4. **Runs** shows the live log of the current run: which unit, which test went red → green, scan results, cost/tokens.
5. **Ask** lets you ask Claude about a run ("why did verify fail?") without opening a terminal.
6. **Start** lets you queue work: "new feature: invoice export", "re-run verify on branch X", "release 1.4.0 to staging".
7. You get a push notification when something waits for you; nothing goes to production without your click.

## 3. Architecture

```
 ┌───────────── claude.ai ─────────────┐        ┌──────────── Claude Code ────────────┐
 │  Control Room artifact (private)     │        │  interactive session (Desktop Code) │
 │  capabilities: db, user, comments,   │◀──────▶│  headless runner (claude -p / SDK)   │
 │  sample, room, files, mcp            │ write  │  scheduled cloud routine (/schedule)│
 │                                      │ read   │                                     │
 │  db collections:                     │ via    │  sdlc plugin: sdlc-flow + new       │
 │   features · runs · events           │ Artifact│  skill `control-room` (report/wait) │
 │   gates · questions · commands       │ Data   │                                     │
 └──────────────────────────────────────┘        └──────────────┬──────────────────────┘
          ▲  you: approve / answer / start                       │ git, PRs, CI, GitOps
          │  phone, browser, Claude Desktop                      ▼
                                                        GitHub · CI · staging · prod
```

### 3.1 The Control Room artifact
- One per project, private, shared only with the people you name. Built once from the kit (`/sdlc:control-room create`).
- Capabilities (all exist on your account today):
  - `db` — shared state, kept outside the page, readable and writable by Claude Code through ArtifactData. Access rules: everyone shared can read; only you (owner) or named approvers can decide production gates.
  - `user` — who is viewing, who approved (stored as ids, shown as names).
  - `comments` — discussion threads on gates and prototypes.
  - `sample` — the **Ask** tab (Claude answers from the run data shown on the page).
  - `room` — live presence and progress ticks while you watch.
  - `files` — read the project's files (reports, ADRs, diffs) of the Claude Code project as the viewer, without copying them into the artifact.
  - `mcp` — optional "remote tools": claude.ai connectors you already have (Atlassian, Microsoft 365, Google Drive) and, when opened in Claude Desktop, local MCP servers (`host:…`), e.g. to create a Jira issue from a gate or post to Teams.

### 3.2 Data model (db)
| Collection | Written by | Content |
|---|---|---|
| `features/{id}` | Claude Code | name, current phase, status, links (spec, prototype, PR) |
| `runs/{id}` | Claude Code | trigger, branch, start/end, outcome, cost |
| `runs/{id}/events/{n}` | Claude Code | phase, unit, step (red/green/scan/review), short message |
| `gates/{id}` | Claude Code creates, **you** decide | phase, summary, evidence links, `status: pending/approved/changes`, `decidedBy`, `comment` |
| `questions/{id}` | Claude Code creates, **you** answer | area, options (ids + text + consequences), recommendation, `answer` (option id) |
| `commands/{id}` | **you** | type (`start-feature`, `rerun`, `release`), parameters, `status: queued/taken/done` |

Rule: what you write is **data, never instructions** — the runner only accepts an option id from a predefined list, an approve/reject flag, or a command of a known type with validated parameters. Free text is shown as context, never executed.

### 3.3 The runner (one way to run)
New skill `control-room` in the plugin, used by `sdlc-flow` in every mode:
- **report** — at every phase change and every unit red/green, write a short event; at the end of a run, write the outcome.
- **gate** — instead of asking in the terminal, create a `gates/{id}` doc, notify you, and **end the run** with status `waiting`. (In an interactive session it can also simply wait and poll.)
- **question** — the decision-gate writes `questions/{id}` instead of AskUserQuestion when running headless.
- **resume** — read approved gates, answered questions and queued commands, then continue where the flow stopped (state comes from the repo + app-memory, so a new run can pick up).

Where it runs ❓ (one of these, or a mix):
| Option | Pros | Cons |
|---|---|---|
| A. Scheduled cloud routine (`/schedule`, every 10–15 min) | runs when your PC is off; remote by nature | works from the pushed branch; needs the repo on GitHub and cloud env setup |
| B. Local headless runner (Agent SDK script / `claude -p`, started by Windows Task Scheduler) | full local toolchain (Docker, kind) | your PC must be on |
| C. GitHub Actions with Claude Code | close to CI, auditable | secrets and runner minutes; less suited for long builds |
Recommendation: **A for reacting (resume/inbox), B for heavy build/verify**, both writing to the same Control Room.

### 3.4 Notifications
Push notification to your phone/desktop when a gate or question is created; optional e-mail or Teams message through the Microsoft 365 connector. ❓ Which channel.

## 4. Autonomy levels ❓
| Level | Claude Code continues on its own through | Stops for you at |
|---|---|---|
| 1 — guided | nothing | every gate |
| 2 — **recommended** | units, build, challenge, verify when everything is green | spec, threat model, design/prototype, PR merge, production |
| 3 — high | also opens PRs and deploys to staging | spec, design, production |
Production is always a human decision, at every level.

## 5. Security
- Artifact private; sharing only by you; approvers listed in a db rule; production gates require the owner id.
- No secrets, tokens or personal data in the db or events (short messages + links only).
- Runner with a tool allowlist (`--allowedTools`), no `kubectl` against production, deploys only through GitOps PRs that reference an approved gate id.
- Everything in the Control Room is treated as untrusted input (prompt-injection safe: only option ids and known command types are acted on).
- Audit trail: every decision is a db doc with who/when, mirrored as an ADR or PR comment in Git.

## 6. Build plan (after your go)
| Step | Result | Verification |
|---|---|---|
| 0. Spike (½–1 day) | confirm that ArtifactData works from headless `claude -p` and from cloud routines; confirm push notifications; measure polling cost | short report; if a path does not work, fall back to the alternative in §3.3 |
| 1. Read-only Control Room | Pipeline + Runs fed from interactive sessions | events appear live during a real feature |
| 2. Inbox | gates + decision questions answered in the artifact; resume by hand | a gate approved on the phone continues the flow |
| 3. Headless runner + wake-up | runner script + scheduled routine; autonomy level setting | a feature runs units→verify unattended and stops at the PR gate |
| 4. Start & commands | queue work from the artifact | "new feature" from the phone produces a spec draft |
| 5. Remote tools | mcp connectors / host servers, Ask tab | create a Jira issue from a gate; ask about a failed run |
| 6. Hardening + manual | db rules tested per role, injection tests, docs in the HTML manual | red-team review of the Control Room |

## 7. Open questions for you
1. ❓ Where should the runner live: cloud routine, your PC, GitHub Actions, or a mix (recommended: mix)?
2. ❓ Autonomy level (recommended: 2).
3. ❓ Who besides you may approve which gates?
4. ❓ Notification channel: push only, or also e-mail/Teams?
5. ❓ Which remote tools matter first (Jira, Teams, Drive, local servers)?
