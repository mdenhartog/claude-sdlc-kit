# Your first app with the kit: a to-do list

This guide takes you from nothing to a working to-do app built with the kit, step by step. Every command is written out. After each step it says **what you should see**; if you see something else, look at [When something goes wrong](#when-something-goes-wrong) at the end.

**What you end up with**
- A project folder `C:\Projects\todo-list` with a Python/FastAPI backend, a React web app and a PostgreSQL database, running in Docker on your PC.
- One feature, *to-do list*, built the kit's way: you describe it, Claude writes the spec, reviews it from several sides, builds it test-first, attacks its own code, and checks everything before it is merged.
- You make the decisions; Claude does the work in between.

**Time**: about 15 minutes of preparation, then 1–2 hours in which Claude works and you approve at a handful of moments.

**Not part of this first test** (all optional, leave them for later): the Control Room (working unattended), the GAMP 5 track, a mobile app, Kubernetes and production releases.

> This is the first complete run through the kit with a real project. If a step behaves differently from what is written here, write down what you saw — that is exactly what this test is for.

---

## Part A — Check your tools (once per PC, 10 minutes)

The kit checks this for you, on Windows, Linux and macOS. The only thing you need first is **Node.js** (the script runs on it): `winget install --id OpenJS.NodeJS.LTS -e` on Windows, or download it from nodejs.org.

Open **PowerShell** (Windows) or a terminal (Linux/macOS) and run:

```powershell
cd C:\Projects\claude-sdlc-kit
node scripts/check-tools.mjs --install
```

**You should see** one line per tool: `ok` (ready), `warn` (optional, e.g. GitHub login) or `MISS` (required, with the exact command to fix it). With `--install` the script installs what it safely can: pnpm, uv and pre-commit everywhere, and Git, Node.js and the GitHub CLI through `winget` (Windows) or Homebrew (macOS). On Linux it prints the `sudo` commands instead of running them. It never installs Docker Desktop or the Claude app for you.

If it says something was installed, **close and reopen the terminal** and run the same command again until it ends with *All required tools are ready*. Then go on to Part B.

**Prefer to check by hand?** These are the same checks, one by one:

| Tool | Check | You should see | If missing, install with |
|---|---|---|---|
| Git | `git --version` | `git version 2.x` | `winget install --id Git.Git -e` |
| Node.js 24 | `node --version` | `v24.x` | `winget install --id OpenJS.NodeJS -e` |
| pnpm | `pnpm --version` | `12.x` or newer | `npm install -g pnpm` |
| uv (Python) | `uv --version` | `uv 0.x` | `winget install --id astral-sh.uv -e` |
| pre-commit | `pre-commit --version` | `pre-commit 4.x` | `uv tool install --force --python 3.13 pre-commit` |
| Docker Desktop | `docker info` | a long list, no error | download Docker Desktop, start it, wait until it says *running* |
| GitHub CLI | `gh auth status` | `Logged in to github.com account <your login>` | `winget install --id GitHub.cli -e`, then `gh auth login` |
| Claude Code | the Claude desktop app with the **Code** tab | — | install the Claude desktop app |

After installing something, **close and reopen PowerShell** so the new command is found.

The kit itself is already on your PC in `C:\Projects\claude-sdlc-kit`. (On another PC: `gh repo clone mdenhartog/claude-sdlc-kit C:\Projects\claude-sdlc-kit`.)

On Linux or macOS the same commands work; install the tools with your package manager instead of `winget`.

---

## Part B — Create the project (5 minutes)

### B1. Make the project from the kit's template

```powershell
cd C:\Projects\claude-sdlc-kit
node scripts/new-project.mjs --name "Todo List" --mobile none
```

**You should see** a series of lines starting with `==>` (copying the template, installing packages, initial commit) and at the end:

```
Done: C:\Projects\todo-list
Next steps:
  1. Open the folder in Claude Code and trust the plugins from .claude/settings.json
  2. /sdlc:setup
  3. /sdlc:feature <name>
```

It takes 30 seconds to a few minutes, depending on your internet connection.

The command has more options (mobile app, GxP track, Bitbucket, agents, AWS, chat channels): see *Create a project: every option* in the manual, or run `node scripts/new-project.mjs --help`.

### B2. Put the project on GitHub (recommended)

The flow ends with a pull request, so the project needs a (private) repository:

```powershell
gh repo create mdenhartog/todo-list --private --source "C:\Projects\todo-list" --push
```

**You should see** `✓ Created repository mdenhartog/todo-list on GitHub` and `✓ Pushed commits`.

### B3. Check that the empty app starts

```powershell
cd C:\Projects\todo-list
docker compose --profile dev up -d --build --wait
```

The first time this takes a few minutes (it downloads images and packages). **You should see** four containers become `Healthy`: `db`, `mail`, `api-dev`, `web-dev`.

Now find the port of the web app — the scaffolder picks free ports, so they can differ per PC:

```powershell
Select-String -Path .env -Pattern "WEB_DEV_PORT|API_DEV_PORT"
```

Open `http://127.0.0.1:<WEB_DEV_PORT>` in your browser (for example `http://127.0.0.1:5173`). **You should see** a page with the title **Todo List** and the text *Built with the claude-sdlc-kit. Start with /sdlc:feature.* The backend's API documentation is at `http://127.0.0.1:<API_DEV_PORT>/docs`.

Leave it running; while Claude builds, you can refresh the page to see the app grow. To stop it later: `docker compose --profile dev down`.

---

## Part C — Open the project in Claude Code (2 minutes)

1. Open the Claude desktop app, go to the **Code** tab and choose **Open folder** → `C:\Projects\todo-list`.
2. Claude Code asks whether you **trust this folder** and whether to **install the plugins** the project lists (`sdlc`, `superpowers`, `frontend-design`, `ui-ux-pro-max`, `claude-hud`). Answer **Yes / Install** to all.
3. Check it worked: type `/sdlc` in the message box. **You should see** a list of commands such as `/sdlc:setup`, `/sdlc:feature`, `/sdlc:verify`.

If the list does not appear, see *"The /sdlc commands do not appear"* at the end.

---

## Part D — Run the setup wizard (10 minutes)

Type:

```
/sdlc:setup
```

Claude asks a series of questions, at most four at a time, with its recommendation as the first option. For a simple to-do app, these answers are right:

| Question | Answer for the to-do test |
|---|---|
| New, scaffolded, existing or reconfigure? | **Scaffolded** (you just made it from the template) |
| Where do specs and stories live? | **Repo docs** (files in the project) |
| Where is the code hosted? | **GitHub** |
| Relational database? | **PostgreSQL** |
| Vector search / time series / cache or queue? | **None** for all three |
| Knowledge MCP servers? | **None** |
| GxP relevance (GAMP 5)? | **Not GxP-relevant** |
| Mobile app? | **Responsive web only** |
| Login, users, roles? | **Decide later** (the first version has no login) |
| Clickable prototype before building? | **No** (keeps the first test short) |
| Design style | **Generate a new style at the first feature**; light and dark; WCAG AA; English |
| Systems to integrate with? | **None** |
| Hosting | **Kubernetes, choices deferred** (you will not release in this test) |
| Production signals | the recommendation (nothing to connect yet) |
| Bug agent after a release | **Off** (there is no release yet in this test; switch it on later with `/sdlc:setup`) |
| Models and token budget | **Automatic model routing, no local model** |
| Autonomy: extra stops beyond the fixed gates? | **Fixed gates only** |

At the end Claude shows a **project workflow**: per phase what will happen and where it stops for you. **Approve it.** Claude records your answers as decisions (ADRs) in `docs/memory/` — you will see them listed.

---

## Part E — Build the to-do feature (1–2 hours, you approve about five times)

### E1. Write down what you want, then start the feature

First the intent: what you want and why, in your own words. Type (this is an example; use your own words):

```
/sdlc:intent to-do list: I want to add tasks with a title, see my open tasks, mark a task as done, and delete a task. Done tasks are shown separately. Everything is stored in the database. No login yet.
```

Claude asks a few short questions for what is missing (why, how you will know it works, what it must not do), writes your answers into `docs/intent/INT-001-…md` as you gave them, and asks **"Does this say what you mean?"** Answer yes. Then start the work:

```
/sdlc:feature to-do list
```

### E2. The moments where Claude stops for you

Claude works through the phases and says after each one where it is. It stops and waits for you at these points:

| # | Phase | What Claude shows you | What you check | What you answer |
|---|---|---|---|---|
| 1 | **0 Intent** | `docs/intent/INT-001-…md`: your idea in your own words, in the standard structure (you confirmed it in E1) | Does it say what you mean? | "Yes, that's it" — or tell what is missing |
| 2 | **1 Spec** | `docs/specs/to-do-list.md`: the acceptance criteria as *Given / When / Then* | Is every behaviour you want there, and nothing you don't want? | "Approved" — or the changes |
| 3 | **2 Threat model + UX** | the threat model and the round-table summary (security, UX, QA and product owner reviewed independently; the moderator merged their views) | Do the points make sense? Anything to decide? | "Approved", and answer any decision question |
| 4 | **3 Design** | the design: API contract, screens and the design style (colours, fonts) | Do you like the look; does the structure fit? | "Approved" — or what to change |
| 5 | **8 Pull request** | a pull request on GitHub with the review record and all checks green | Read the summary; try the app (Part F) | Merge the pull request (or ask for changes) |

Between moments 4 and 5 Claude works **on its own** (phases 4–7): it splits the feature into small units, writes a failing test first for each unit, then the code, lets the critics attack it (red team, code reviewer, security reviewer), fixes every finding with a new test, and runs all checks. You will see short status lines such as *"unit add-task: test red → green"*. You do not need to do anything; you can watch the page grow in your browser.

If Claude asks a **decision question** in between (for example *"Where should tasks be sorted: newest first or by due date?"*), pick an option — the first one is its recommendation.

### E3. Check the work yourself (optional, any time)

```
/sdlc:verify
```

Runs everything: backend and web tests, security scans, cleanup checks, and the browser tests on phone, tablet and desktop size. **You should see** a summary with every check green.

---

## Part F — See and use your app

If the stack from B3 is still running, just refresh `http://127.0.0.1:<WEB_DEV_PORT>`. Otherwise start it again:

```powershell
cd C:\Projects\todo-list
docker compose --profile dev up -d --build --wait
```

**You should see** your to-do list: add a task, mark it done, delete it. Try it on your phone size too (in Chrome: F12 → the phone icon).

Stop everything with:

```powershell
docker compose --profile dev down
```

---

## When something goes wrong

| What you see | What to do |
|---|---|
| `Missing tools: …` when creating the project | Run `node scripts/check-tools.mjs --install` (Part A), reopen PowerShell, run the command again. |
| `… is already a kit project: nothing is scaffolded again` | You already made it once; running the command again only repairs what was left open (owner, plugin source, Git hooks). For a second project use another name (`--name "Todo List 2"`). |
| `Not logged in to GitHub: image names say ghcr.io/OWNER/…` | Nothing to do by hand: the image names follow the GitHub repository. Run `gh auth login` or push the project to GitHub; the next commit fills in the owner (`node scripts/images.mjs sync`). For an organisation, create the repository there. |
| pre-commit fails to install with a C compiler or `Microsoft C++ Build Tools` error | uv picked a brand-new Python without ready-made packages. Run `uv tool install --force --python 3.13 pre-commit`. |
| `Access denied` (`Toegang geweigerd`) when starting `pre-commit.exe` | Antivirus or company policy blocks the file in `~/.local/bin`. Ask IT to allow it; until then the hooks do not run locally (CI still checks everything). |
| Plugins are missing in a new project (the VS Code extension showed no prompt to install them) | Run the create command again (it repairs the existing project and installs the plugins with the `claude` CLI, also the one inside the VS Code extension), then reload the window (*Developer: Reload Window*). |
| A plugin is reported as `skip … you already have …` | You already have it from another source (for example superpowers through claude.ai); it is switched off for this project in `.claude/settings.local.json` so skills do not appear twice. Remove that line to use the project's pinned version instead. |
| A release pull request waits for *Approve and run* | `release-please` opens it as the GitHub Actions bot, and GitHub holds such runs. Create a fine-grained token (this repository: contents and pull requests, write) and save it as the repository secret `RELEASE_PLEASE_TOKEN`; from then on the release pull request runs CI by itself. |
| `git push` takes long or fails on pyright, eslint or tsc | The whole-project checks run on `git push` (the pre-push hook), not on every commit. Fix what they report; while building, `node scripts/check.mjs unit` finds the same problems earlier. |
| `Docker (running)` is missing, or containers do not start | Start Docker Desktop and wait until it says *running*; then run the step again. |
| A container is not `Healthy` | Is Docker Desktop running? Then: `docker compose --profile dev logs <name>` and send the last lines to Claude. |
| The page does not open | Check the port in `.env` (`WEB_DEV_PORT`); the first start can take a few minutes while packages install. |
| The `/sdlc` commands do not appear | In Claude Code type `/plugin` and check that `sdlc@claude-sdlc-kit` is installed and enabled. If not: `/plugin marketplace add mdenhartog/claude-sdlc-kit`, then `/plugin install sdlc@claude-sdlc-kit`, and restart the session. |
| `Repository not found` when pushing | Git is using another GitHub account than yours (this happens after logging in a second account in `gh`). Ask Claude: *"Which GitHub account does git use? Repair it to mine."* |
| Claude says a hook blocked an action (*TDD guard*, *git guard*) | That is the kit working: it refused code without a test, or a commit straight to `main`. Let Claude continue; it will write the test or use a branch. |
| You are unsure what to answer | Ask Claude in plain words: *"What happens if I approve this?"* — it will explain. |

---

## Quick reference

| You want to… | Do |
|---|---|
| Create a new project | `node scripts/new-project.mjs --name "<name>" --mobile none` in the kit folder |
| Configure it | `/sdlc:setup` |
| Build something | `/sdlc:feature <what you want, in your own words>` |
| Check everything | `/sdlc:verify` |
| Start the app | `docker compose --profile dev up -d --build --wait` |
| Stop the app | `docker compose --profile dev down` |
| Find the ports | `Select-String -Path .env -Pattern PORT` |
| Look up anything else | the manual: `C:\Projects\claude-sdlc-kit\docs\manual\index.html` |
