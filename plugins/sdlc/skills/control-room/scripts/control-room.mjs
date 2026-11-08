#!/usr/bin/env node
// Control Room CLI (skill control-room): gates are pull requests and decision questions are issues on
// the Git host; this tool opens them, reads the decisions people made there (reviews, merges,
// `/choose` comments - identity and time from the host), records them once in the local store and
// keeps one status issue per repository up to date. Every command prints JSON.
//
//   node control-room.mjs init
//   node control-room.mjs feature  --id notes --name "Notes" --phase 1 [--summary "..."]
//   node control-room.mjs event    --run r-1 --feature notes --phase 5 --step green --message "unit 3 of 5 green" [--unit u]
//   node control-room.mjs gate open --id g-notes-spec --feature notes --kind spec --phase 1 --title "Approve the spec for Notes?"
//        [--summary "..."] [--highlight "..."]... [--check "..."]... [--link name=path-or-https]...
//        (--base feat/notes --head gate/notes-spec | --pr <number of the existing pull request>)
//   node control-room.mjs gate check
//   node control-room.mjs question open --id q-storage --feature invoices --phase 2 --area data --prompt "..." [--context "..."]
//        --option id=text... [--consequence id=text]... [--recommend id]
//   node control-room.mjs question check
//   node control-room.mjs status [--publish]
//   node control-room.mjs doctor
// Common option: --root <project root> (default: current directory).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decideGate, decideQuestion } from "./decide.mjs";
import { createGithub } from "./github.mjs";
import { gateBody, questionBody, recordedComment, statusBody } from "./render.mjs";
import * as store from "./store.mjs";

const LABELS = [
  ["sdlc:gate", "d97706", "A decision the SDLC flow waits for"],
  ["sdlc:decision", "7c3aed", "A decision question from the SDLC flow"],
  ["sdlc:status", "0e7490", "Status of all features (updated by the runner)"],
  ...store.GATE_KINDS.map((k) => [`sdlc:${k}`, "6b7280", `Gate kind: ${k}`]),
];
const KIND_TITLE = { spec: "Spec", threat: "Threat model", design: "Design", prototype: "Prototype", plan: "Plan", pr: "Pull request", staging: "Staging", production: "Production", gxp: "GxP", other: "Gate" };

function parse(argv) {
  const positional = [];
  const opts = { link: {}, option: {}, consequence: {}, highlight: [], check: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) { positional.push(argv[i]); continue; }
    const key = argv[i].slice(2);
    if (key === "publish") { opts.publish = true; continue; }
    const value = argv[++i];
    if (value === undefined) throw new Error(`--${key} needs a value`);
    if (["link", "option", "consequence"].includes(key)) {
      const at = value.indexOf("=");
      if (at < 1) throw new Error(`--${key} expects name=value`);
      opts[key][value.slice(0, at)] = value.slice(at + 1);
    } else if (key === "highlight" || key === "check") opts[key].push(value);
    else opts[key] = value;
  }
  return { positional, opts };
}

/** Who is asked to review a gate of this kind; never the bot or the author. */
function reviewersFor(kind, roles, author) {
  const people = kind === "production" ? [roles.owner] : kind === "gxp" ? [roles.owner, ...roles.qa] : [roles.owner, ...roles.approvers];
  return [...new Set(people)].filter((l) => l !== roles.bot && l !== String(author ?? "").toLowerCase());
}

/** The unit-level build status of the project (scripts/status.mjs), escaped for the host; empty when the project has none. */
function buildProgress(root) {
  const script = join(root, "scripts", "status.mjs");
  if (!existsSync(script)) return "";
  const r = spawnSync("node", [script, "--root", root, "--stdout", "--escape", "--no-prs"], { encoding: "utf8", timeout: 30_000 });
  return r.status === 0 ? r.stdout.trim() : "";
}

function publishStatus(root, gh) {
  const progress = buildProgress(root);
  const body = statusBody(store.status(root).features) + (progress ? `\n\n${progress}` : "");
  const issue = gh.findOpenIssue("sdlc:status") ?? gh.createIssue({ title: "SDLC status", body, labels: ["sdlc:status"] });
  gh.editIssue(issue.number, body);
  return issue;
}

function openGate(root, gh, o) {
  const roles = gh.rolesFromDefaultBranch();
  gh.ensureLabels(LABELS);
  const gate = store.createGate(root, { id: o.id, feature: o.feature, kind: o.kind, phase: o.phase, title: o.title, summary: o.summary, highlights: o.highlight, checks: o.check, links: o.link });
  const feature = store.status(root).features.find((f) => f.id === o.feature);
  const repo = gh.repo();
  const body = gateBody({ id: o.id, ...gate }, feature, roles, { repoUrl: repo.url, branch: repo.branch });
  let pr;
  if (o.pr) {
    pr = gh.pullRequest(o.pr);
    gh.editPullRequest(pr.number, body);
  } else {
    if (!o.base || !o.head) throw new Error("gate open needs --base and --head (or --pr for an existing pull request)");
    pr = gh.createPullRequest({ base: o.base, head: o.head, title: `${KIND_TITLE[o.kind]} gate · ${feature.name}: ${gate.title}`, body,
      labels: ["sdlc:gate", `sdlc:${o.kind}`], reviewers: reviewersFor(o.kind, roles, gh.whoami()) });
  }
  store.attachHost(root, "gate", o.id, { number: pr.number, url: pr.url, headSha: pr.headSha });
  publishStatus(root, gh);
  return { id: o.id, url: pr.url, number: pr.number };
}

function checkGates(root, gh) {
  const roles = gh.rolesFromDefaultBranch();
  const decided = [];
  const waiting = [];
  for (const gate of store.status(root).pendingGates.filter((g) => g.host)) {
    const pr = gh.pullRequest(gate.host.number);
    const decision = decideGate({ kind: gate.kind, headSha: pr.headSha, author: pr.author, mergedBy: pr.mergedBy, mergedAt: pr.mergedAt }, gh.reviews(pr.number), roles);
    if (decision.status === "pending") { waiting.push({ id: gate.id, url: pr.url, ignored: decision.ignored }); continue; }
    store.attachHost(root, "gate", gate.id, { number: pr.number, url: pr.url, headSha: pr.headSha });
    store.recordDecision(root, gate.id, decision);
    gh.commentPullRequest(pr.number, recordedComment(gate, decision, pr.headSha));
    decided.push({ id: gate.id, kind: gate.kind, feature: gate.feature, status: decision.status, by: decision.by, at: decision.at, sha: pr.headSha,
      ...(decision.status === "changes" ? { comment: decision.comment, untrustedText: true } : {}) });
  }
  if (decided.length) publishStatus(root, gh);
  return { decided, waiting };
}

function openQuestion(root, gh, o) {
  const roles = gh.rolesFromDefaultBranch();
  gh.ensureLabels(LABELS);
  const q = store.createQuestion(root, { id: o.id, feature: o.feature, phase: o.phase, area: o.area, prompt: o.prompt, context: o.context, options: o.option, consequences: o.consequence, recommend: o.recommend });
  const feature = store.status(root).features.find((f) => f.id === o.feature);
  const issue = gh.createIssue({ title: `Decision · ${feature.name}: ${q.prompt}`, body: questionBody({ id: o.id, ...q }, feature, roles), labels: ["sdlc:decision"] });
  store.attachHost(root, "question", o.id, issue);
  publishStatus(root, gh);
  return { id: o.id, url: issue.url, number: issue.number };
}

function checkQuestions(root, gh) {
  const roles = gh.rolesFromDefaultBranch();
  const answered = [];
  const open = [];
  for (const q of store.status(root).openQuestions.filter((x) => x.host)) {
    const result = decideQuestion(q, gh.issueComments(q.host.number), roles);
    if (result.status !== "answered") { open.push({ id: q.id, url: q.host.url, ignored: result.ignored }); continue; }
    store.recordAnswer(root, q.id, result);
    gh.commentIssue(q.host.number, `**Recorded by the SDLC runner:** \`${result.option}\` chosen by @${result.by}. It becomes an ADR and the paused phase continues at the next run.`);
    gh.closeIssue(q.host.number);
    answered.push({ id: q.id, feature: q.feature, option: result.option, by: result.by, at: result.at });
  }
  if (answered.length) publishStatus(root, gh);
  return { answered, open };
}

function doctor(gh) {
  const checks = [];
  const add = (level, text) => checks.push({ level, text });
  let me = null;
  try { me = gh.whoami(); add("ok", `gh is logged in as @${me}`); } catch (e) { add("fail", `gh is not logged in: ${e.message}`); }
  let roles = null;
  try { roles = gh.rolesFromDefaultBranch(); add("ok", `roles file on the default branch: owner @${roles.owner}, ${roles.approvers.length} approver(s), ${roles.qa.length} QA`); } catch (e) { add("fail", e.message); }
  if (me && roles) {
    if (roles.bot && me.toLowerCase() === roles.bot) add("ok", `the runner runs as the bot account @${me}`);
    else if (me.toLowerCase() === roles.owner) add("warn", `the runner runs as the owner @${me}: the owner cannot approve pull requests the runner opens, and the runner holds the owner's rights. Use a bot account (roles.json "bot").`);
    else add("warn", `the runner runs as @${me}, which is not the bot listed in roles.json`);
  }
  try {
    const branch = gh.repo().branch;
    const p = gh.branchProtection(branch);
    if (p === "active") add("ok", `${branch} requires an approving review on the server`);
    else add("warn", `${branch}: reviews are not enforced by the server (${p === "unavailable" ? "this plan does not offer branch protection for private repositories" : "no branch protection"}). The runner's own checks still apply; a misbehaving runner with write access could merge. Decide per project: paid plan, public repository, or accept this risk.`);
  } catch (e) { add("fail", `could not read branch protection: ${e.message}`); }
  return { ok: !checks.some((c) => c.level === "fail"), checks };
}

/** CLI entry; `gh` can be injected (tests). Returns the JSON text it prints. */
export function main(argv, { gh = null } = {}) {
  const { positional: [command, sub], opts } = parse(argv);
  const root = resolve(opts.root ?? process.cwd());
  store.ensureLayout(root);
  const host = () => (gh ??= createGithub());
  const actions = {
    init: () => ({ ok: true, next: "Commit .sdlc/roles.json on the default branch: {\"owner\": \"<login>\", \"approvers\": [], \"qa\": [], \"bot\": \"<bot login>\"}" }),
    feature: () => store.upsertFeature(root, opts),
    event: () => store.recordEvent(root, opts),
    gate: () => (sub === "open" ? openGate(root, host(), opts) : sub === "check" ? checkGates(root, host()) : null),
    question: () => (sub === "open" ? openQuestion(root, host(), opts) : sub === "check" ? checkQuestions(root, host()) : null),
    status: () => (opts.publish ? { ...store.status(root), issue: publishStatus(root, host()) } : store.status(root)),
    doctor: () => doctor(host()),
  };
  const result = actions[command]?.();
  if (result === undefined || result === null) throw new Error(`unknown command '${[command, sub].filter(Boolean).join(" ")}' (init, feature, event, gate open|check, question open|check, status, doctor)`);
  return JSON.stringify(result, null, 2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(main(process.argv.slice(2)));
  } catch (error) {
    console.error(`control-room: ${error.message}`);
    process.exit(1);
  }
}
