# Round table: rebuilding the Control Room (2026-10-24)

Status: **decided by the user, 2026-10-24** — Git host pull requests as decision surface; a separate bot account for the runner; server-side protection decided per project. Reviewers (independent, in parallel): ux-critic, architect, security-architect, qa-strategist, product-owner. Input: the user's live test of the Control Room artifact (approve buttons missing, votes not found, Start work forms dead in the viewer, adding a person impossible, screen not understandable, contradictory example data, every fix verified only by the user).

## Decision (recommended)
**Make the Git host the place where people decide; drop the claude.ai artifact as decision surface.**
Every human gate becomes a small pull request (or a review request on the feature PR) whose body says what you approve, what happens next and what was checked, with the document itself rendered (spec, threat model, design). Approve = an approving review; Request changes = a "request changes" review whose text is review input. Decision questions become issues answered with an exact `/choose <option-id>` comment; new work becomes an issue form. Headless runs read decisions with `gh` on every tick, so an approval on the phone continues the flow at the next tick with no sync session. The artifact can come back later as a read-only status page; it never holds decisions again.

## Consensus (what we change)
| # | Change | Reviewers |
|---|---|---|
| 1 | Decisions live where headless runs can read them (Git host), not in the artifact db; no hand-run sync | architect, security, product owner, UX (QA: same goal, different surface) |
| 2 | A gate shows the content itself, in plain words what is decided, what each button triggers, and where the feature is in the flow; production looks different and names version and environment | UX, product owner, architect |
| 3 | A vote is bound to what was reviewed (head commit SHA); work that changes after a review needs a new review | security (hosts dismiss stale reviews natively) |
| 4 | Who may decide is a committed roles file read from `main` (GitHub logins → approver / QA / owner) plus CODEOWNERS; never from a file the runner can write | security, architect |
| 5 | Identity comes from the Git host's server (reviewer login, server timestamps, audit log); never from client clocks, commit authors or Claude acting as the owner | security, architect |
| 6 | The runner gets its own identity (a free bot account) with a narrow token: push feature branches, open PRs; no merge, no review, no admin. Its tool allowlist is narrowed (no `gh pr merge`/`gh pr review`, no `git push` to main, `node` only for the kit scripts), with deny rules | security, architect |
| 7 | Feature status is derived from gate decisions in one place; invariant: at most one open gate per feature and it matches the feature's phase | architect, UX, product owner, QA |
| 8 | Smallest version first: gates + decision questions + push with deep link + one status line per feature. Later: run log, re-run verify, new-feature issue form. Out for now: People tab (the host manages accounts), Ask tab, remote tools | product owner, UX |
| 9 | Nothing reaches the user before an automated end-to-end test passes on a throwaway sandbox repo with two accounts (owner + approver): approve → tick continues; production approval by a non-owner rejected; stale review rejected; `/choose` from a stranger ignored; runner token cannot merge, self-approve or push to main. The user gets an evidence report, not "please try" | QA, product owner, security, architect |
| 10 | Text people write (intent, review comments) only goes into files as data, never into the runner's instructions; canary tests prove it | security |

## Conflicts and trade-offs
- **Git host vs a local web page served from the PC (QA's preference).** A local page is fully testable, but needs a tunnel to reach the phone, its own login for every approver, and opens a listener on a machine that runs code (security and architect reject it). The Git host gives identity, phone app, notifications and audit for free, and our part (the `gh` adapter) is testable with fixtures and a sandbox repo. **Recommendation: Git host.**
- **Server-side enforcement on a private repository.** Branch protection and required reviewers on private repositories need GitHub Pro/Team (not GitHub Free). Without them the runner's own checks (`apply` reading reviews from the GitHub API, reviewer logins against the roles file) still hold — the bot cannot review as the owner — but nothing on the server stops a misbehaving runner from merging if its token can write the branch. Options: paid plan, public repository, or accept the residual risk with a token that has no write access to `main` (via a fork-based flow). **Recommendation: decide per project; the kit supports all three and `doctor` reports which protection is active.**
- **Bitbucket projects.** The same model maps to Bitbucket pull requests, approvals and issues (or Jira); server-side merge checks need Bitbucket Premium. Same trade-off.

## Rejected findings
- Keep the artifact as the decision surface after a rebuild — rejected: headless runs still cannot reach it and the viewer cannot be tested before the user sees it.
- A repo decisions file edited on the phone — rejected: commit authors can be faked, YAML on a phone invites errors.
- Claude Desktop / Remote Control as approval surface — rejected: no multi-person role model.

## Questions for the user
1. Approval surface: GitHub (or Bitbucket) pull requests and issues — recommended — or keep a rebuilt artifact?
2. Runner identity: a separate free bot account for the runner (needed so you can approve the PRs it opens)?
3. Private repositories: paid plan for server-side protection, or accept the residual risk documented above?

## ADR proposal (status proposed)
`ADR-CR-002 (accepted 2026-10-24) · Git host as the gate and decision surface for headless SDLC runs · area:control-room · supersedes the artifact-as-inbox part of docs/proposals/headless-control-room.md`. Consequences: approvers need accounts on the Git host; the runner needs its own identity; the artifact becomes optional and read-only.

## Next step
After the user's answers: write the spec with these acceptance criteria, build the `gh` adapter and gate PR template test-first, run the sandbox end-to-end and abuse tests, and only then hand over with an evidence report.

## Evidence: end-to-end test on GitHub (2026-10-24)
`node scripts/control-room-e2e.mjs --bot mdenhartog-dev-bot` on a throwaway private repository under the owner's account (deleted afterwards): **19/19 checks passed.**
- The bot accepted the invitation; `doctor` saw the bot, the roles file on `main` and no server-side protection (private repository, free plan).
- The gate pull request was opened by the bot, asked the owner to review, and says what is decided and what happens next; the status issue showed the feature and what it waits for.
- GitHub refused the bot approving its own pull request ("Can not approve your own pull request").
- An approval of an older commit did not count; the owner's approval of the latest commit was recorded once and confirmed on the pull request.
- A `/choose` from the bot was ignored; the owner's choice was recorded and the issue closed.
- The production gate asked only the owner.
- Residual risk confirmed: on this plan the bot token **can** merge into `main`; only the runner's deny list (no `gh`, no pushes to `main`) prevents it. Projects that need more choose a paid plan with branch protection or a public repository.
- The first run found a real defect (`gh repo view` ignored `GH_REPO` outside a git checkout); fixed with a test before the second run.
