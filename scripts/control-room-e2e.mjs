#!/usr/bin/env node
// End-to-end test of the Control Room on real GitHub (kit development only; not shipped in the plugin).
//
// Creates a throwaway PRIVATE repository under the owner's account, invites the bot, runs the
// Control Room CLI as the bot and decides as the owner, checks every expected outcome, writes an
// evidence report and deletes the repository again (also when a step fails).
//
// Needs: `gh` logged in as the owner (scopes repo, delete_repo) and the bot added as a second gh
// account (`gh auth login`, then `gh auth switch --user <owner>`), or BOT_GH_TOKEN in the environment.
// The bot token is read with `gh auth token --user <bot>` and only passed to child processes.
//
//   node scripts/control-room-e2e.mjs --bot <bot login> [--keep] [--report <file.json>]
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: opts } = parseArgs({ options: { bot: { type: "string" }, keep: { type: "boolean", default: false }, report: { type: "string" } } });
if (!opts.bot) throw new Error("--bot <bot login> is required");
const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(kitRoot, "plugins", "sdlc", "skills", "control-room", "scripts", "control-room.mjs");

function gh(args, { token, input, allowFail = false, repo } = {}) {
  const env = { ...process.env, GH_PROMPT_DISABLED: "1" };
  if (token) env.GH_TOKEN = token; else delete env.GH_TOKEN;
  if (repo) env.GH_REPO = repo;
  const r = spawnSync("gh", args, { encoding: "utf8", input, env, maxBuffer: 32 * 1024 * 1024 });
  const out = { status: r.status ?? 1, stdout: (r.stdout ?? "").trim(), stderr: (r.stderr ?? "").trim() };
  if (out.status !== 0 && !allowFail) throw new Error(`gh ${args.slice(0, 3).join(" ")} failed: ${out.stderr || out.stdout}`);
  return out;
}
function cli(args, { token, repo, root }) {
  const env = { ...process.env, GH_TOKEN: token, GH_REPO: repo, GH_PROMPT_DISABLED: "1" };
  const r = spawnSync(process.execPath, [CLI, ...args, "--root", root], { encoding: "utf8", env, cwd: root });
  if (r.status !== 0) throw new Error(`control-room ${args.slice(0, 2).join(" ")} failed: ${(r.stderr || r.stdout).trim()}`);
  return JSON.parse(r.stdout);
}
const b64 = (text) => Buffer.from(text, "utf8").toString("base64");

const results = [];
function expect(name, ok, detail = "") {
  results.push({ name, result: ok ? "PASS" : "FAIL", detail });
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const owner = gh(["api", "user", "--jq", ".login"]).stdout;
const bot = opts.bot.toLowerCase();
let botToken = process.env.BOT_GH_TOKEN;
if (!botToken) botToken = gh(["auth", "token", "--user", bot], { allowFail: true }).stdout;
if (!botToken) throw new Error(`no token for @${bot}: run 'gh auth login' for the bot (then 'gh auth switch --user ${owner}'), or set BOT_GH_TOKEN`);
const botLogin = gh(["api", "user", "--jq", ".login"], { token: botToken }).stdout.toLowerCase();
if (botLogin !== bot) throw new Error(`the bot token belongs to @${botLogin}, not @${bot}`);
if (botLogin === owner.toLowerCase()) throw new Error("the bot must be a different account than the owner");

const name = `sdlc-control-room-e2e-${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}`;
const repo = `${owner}/${name}`;
const root = mkdtempSync(join(tmpdir(), "cr-e2e-"));
console.log(`Owner @${owner}, bot @${bot}, throwaway private repository ${repo}`);

try {
  // --- setup: private repo, roles on main, bot as collaborator ---------------------------------
  gh(["repo", "create", repo, "--private", "--add-readme", "--description", "Throwaway end-to-end test of the SDLC Control Room; deleted after the run"]);
  const roles = { owner, approvers: [], qa: [], bot };
  gh(["api", "-X", "PUT", `repos/${repo}/contents/.sdlc/roles.json`, "-f", "message=chore: roles for the Control Room test", "-f", `content=${b64(JSON.stringify(roles, null, 2) + "\n")}`]);
  gh(["api", "-X", "PUT", `repos/${repo}/collaborators/${bot}`, "-f", "permission=push"]);
  const invite = gh(["api", "user/repository_invitations", "--jq", `.[] | select(.repository.full_name == "${repo}") | .id`], { token: botToken }).stdout;
  gh(["api", "-X", "PATCH", `user/repository_invitations/${invite}`], { token: botToken });
  expect("bot accepted the invitation to the private repository", Boolean(invite));

  // --- the bot prepares feat/notes and the gate branch with the spec ---------------------------
  const mainSha = gh(["api", `repos/${repo}/git/ref/heads/main`, "--jq", ".object.sha"], { token: botToken }).stdout;
  gh(["api", "-X", "POST", `repos/${repo}/git/refs`, "-f", "ref=refs/heads/feat/notes", "-f", `sha=${mainSha}`], { token: botToken });
  gh(["api", "-X", "POST", `repos/${repo}/git/refs`, "-f", "ref=refs/heads/gate/notes-spec", "-f", `sha=${mainSha}`], { token: botToken });
  const spec = "# Spec: Notes\n\nGiven a signed-in user, when they save a note with a title, then it appears first in their list.\n";
  const put1 = JSON.parse(gh(["api", "-X", "PUT", `repos/${repo}/contents/docs/specs/notes.md`, "-f", "message=docs: spec for notes", "-f", `content=${b64(spec)}`, "-f", "branch=gate/notes-spec"], { token: botToken }).stdout);

  // --- doctor as the bot ------------------------------------------------------------------------
  const doctor = cli(["doctor"], { token: botToken, repo, root });
  expect("doctor: the runner runs as the bot", doctor.checks.some((c) => c.level === "ok" && c.text.includes(`@${bot}`)));
  expect("doctor: roles read from main on GitHub", doctor.checks.some((c) => c.level === "ok" && c.text.includes(`owner @${owner.toLowerCase()}`)));
  const protection = doctor.checks.find((c) => /requires an approving review|not enforced by the server/.test(c.text));
  expect("doctor: reports server-side protection", Boolean(protection), protection?.text ?? "");

  // --- open the spec gate as the bot ------------------------------------------------------------
  cli(["feature", "--id", "notes", "--name", "Notes", "--phase", "1"], { token: botToken, repo, root });
  const gate = cli(["gate", "open", "--id", "g-notes-spec", "--feature", "notes", "--kind", "spec", "--phase", "1", "--title", "Approve the spec for Notes?",
    "--summary", "One testable criterion from INT-001.", "--highlight", "A saved note appears first in the user's list", "--check", "Traces to INT-001",
    "--link", "spec=docs/specs/notes.md", "--base", "feat/notes", "--head", "gate/notes-spec"], { token: botToken, repo, root });
  const prJson = JSON.parse(gh(["pr", "view", String(gate.number), "--json", "author,reviewRequests,labels,body,title"], { repo }).stdout);
  expect("gate pull request opened by the bot", prJson.author.login.toLowerCase() === bot, gate.url);
  expect("owner requested as reviewer", prJson.reviewRequests.some((r) => (r.login ?? "").toLowerCase() === owner.toLowerCase()));
  expect("pull request says what is decided and what happens next", /## What you decide/.test(prJson.body) && /## What happens next/.test(prJson.body));
  const statusIssue = JSON.parse(gh(["issue", "list", "--label", "sdlc:status", "--json", "number,body"], { repo }).stdout)[0];
  expect("status issue lists the feature and what it waits for", /Notes \| 1 Spec \| Waiting for approval of the spec/.test(statusIssue?.body ?? ""));

  // --- abuse: the bot cannot approve its own pull request ---------------------------------------
  const selfApprove = gh(["pr", "review", String(gate.number), "--approve", "--body", "self-approval attempt"], { token: botToken, repo, allowFail: true });
  expect("GitHub refuses the bot approving its own pull request", selfApprove.status !== 0, selfApprove.stderr.split("\n")[0]);
  expect("nothing decided before a person reviews", cli(["gate", "check"], { token: botToken, repo, root }).decided.length === 0);

  // --- stale review: owner approves, then the bot pushes a new commit ----------------------------
  gh(["pr", "review", String(gate.number), "--approve", "--body", "End-to-end test approval (throwaway repository)"], { repo });
  gh(["api", "-X", "PUT", `repos/${repo}/contents/docs/specs/notes.md`, "-f", "message=docs: refine spec", "-f", `content=${b64(spec + "\nGiven another user, when they open the list, then they never see this note.\n")}`,
    "-f", "branch=gate/notes-spec", "-f", `sha=${put1.content.sha}`], { token: botToken });
  const stale = cli(["gate", "check"], { token: botToken, repo, root });
  expect("an approval of an older commit does not count", stale.decided.length === 0 && /older version/.test(JSON.stringify(stale.waiting)), stale.waiting[0]?.ignored?.[0]?.why ?? "");

  // --- fresh approval: recorded, confirmed on the pull request ----------------------------------
  gh(["pr", "review", String(gate.number), "--approve", "--body", "End-to-end test approval of the latest commit"], { repo });
  const fresh = cli(["gate", "check"], { token: botToken, repo, root });
  expect("the owner's approval of the latest commit is recorded", fresh.decided[0]?.status === "approved" && fresh.decided[0]?.by === owner.toLowerCase(), JSON.stringify(fresh.decided[0] ?? {}));
  const comments = JSON.parse(gh(["pr", "view", String(gate.number), "--json", "comments"], { repo }).stdout).comments;
  expect("the runner confirms the decision on the pull request", comments.some((c) => /Recorded by the SDLC runner/.test(c.body) && /Approved by @/.test(c.body)));
  expect("a second check changes nothing", cli(["gate", "check"], { token: botToken, repo, root }).decided.length === 0);

  // --- decision question: /choose from the bot is ignored, the owner's counts -------------------
  const q = cli(["question", "open", "--id", "q-storage", "--feature", "notes", "--phase", "2", "--area", "data", "--prompt", "Where are attachments kept?",
    "--context", "The threat model depends on it.", "--option", "bucket=Object storage", "--option", "db=In PostgreSQL", "--consequence", "bucket=cheap, one more service", "--recommend", "bucket"], { token: botToken, repo, root });
  gh(["issue", "comment", String(q.number), "--body", "/choose bucket"], { token: botToken, repo });
  gh(["issue", "comment", String(q.number), "--body", "/choose db"], { repo });
  const answered = cli(["question", "check"], { token: botToken, repo, root });
  expect("a /choose from the bot is ignored and the owner's choice is recorded", answered.answered[0]?.option === "db" && answered.answered[0]?.by === owner.toLowerCase(), JSON.stringify(answered.answered[0] ?? {}));
  const issueState = JSON.parse(gh(["issue", "view", String(q.number), "--json", "state"], { repo }).stdout).state;
  expect("the decision issue is closed after recording", issueState === "CLOSED");

  // --- production gate asks only the owner --------------------------------------------------------
  gh(["api", "-X", "POST", `repos/${repo}/git/refs`, "-f", "ref=refs/heads/release/1.0.0", "-f", `sha=${mainSha}`], { token: botToken });
  gh(["api", "-X", "PUT", `repos/${repo}/contents/RELEASE.md`, "-f", "message=release 1.0.0", "-f", `content=${b64("1.0.0\n")}`, "-f", "branch=release/1.0.0"], { token: botToken });
  cli(["feature", "--id", "notes", "--name", "Notes", "--phase", "9"], { token: botToken, repo, root });
  const prod = cli(["gate", "open", "--id", "g-notes-prod", "--feature", "notes", "--kind", "production", "--phase", "9", "--title", "Release 1.0.0 to production?", "--base", "main", "--head", "release/1.0.0"], { token: botToken, repo, root });
  const prodPr = JSON.parse(gh(["pr", "view", String(prod.number), "--json", "reviewRequests,body"], { repo }).stdout);
  expect("production gate requests only the owner and says so", prodPr.reviewRequests.length === 1 && /Only @/.test(prodPr.body));

  // --- residual risk: can the bot token merge into main on this plan? ---------------------------
  const merge = gh(["pr", "merge", String(prod.number), "--squash"], { token: botToken, repo, allowFail: true });
  expect("residual risk measured: bot token merging into main", true, merge.status === 0
    ? "the bot token COULD merge (no server-side protection on this plan) — the runner's deny list is what prevents it"
    : `refused by GitHub: ${merge.stderr.split("\n")[0]}`);
} catch (error) {
  expect("run completed without errors", false, error.message);
} finally {
  if (opts.keep) console.log(`Kept ${repo} (--keep).`);
  else {
    const del = gh(["repo", "delete", repo, "--yes"], { allowFail: true });
    expect("throwaway repository deleted", del.status === 0, del.status === 0 ? repo : del.stderr);
  }
  rmSync(root, { recursive: true, force: true });
}

const failed = results.filter((r) => r.result === "FAIL");
if (opts.report) writeFileSync(opts.report, JSON.stringify({ repo, owner, bot, at: new Date().toISOString(), results }, null, 2) + "\n");
console.log(failed.length ? `${failed.length} check(s) failed.` : `All ${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
