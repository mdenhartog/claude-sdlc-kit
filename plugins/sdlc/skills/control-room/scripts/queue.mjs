#!/usr/bin/env node
// Control Room queue (skill control-room): the repo-local half of the Control Room.
//
// Runners (headless `claude -p`, scheduled desktop tasks, interactive sessions) write features,
// runs, events, gates and questions here; a session that has the Artifact tools syncs the outbox
// to the Control Room artifact's db and pulls the votes back into an inbox file. `apply` validates
// those votes - the only path by which anything a person wrote in the Control Room reaches the
// flow. Only gate decisions, option ids and known command types with validated parameters pass;
// free text is kept as data and flagged untrusted. Cross-platform, no dependencies.
//
//   node queue.mjs init
//   node queue.mjs feature  --id notes --name "Notes" --phase 5 --status running [--link spec=docs/specs/notes.md]
//   node queue.mjs run      --id r-20261024-1 --trigger schedule --branch feat/notes --status running
//   node queue.mjs event    --run r-20261024-1 --phase 5 --step green --message "unit notes-create green" [--unit notes-create]
//   node queue.mjs gate     --id g-notes-spec --kind spec --phase 1 --summary "Spec ready" [--link spec=docs/specs/notes.md]
//   node queue.mjs question --id q-idp --area identity --prompt "Which IdP?" --option keycloak="Keycloak" --option entra="Entra ID" --recommend keycloak
//   node queue.mjs outbox                      # JSON [{path, data}] for the sync session
//   node queue.mjs ack --path gates/g-notes-spec [--path ...]
//   node queue.mjs apply --inbox <file.json>   # {roles, votes} pulled from the artifact db
//   node queue.mjs command-done --id <cid> --status done|failed [--note "..."]
//   node queue.mjs status                      # pending gates/questions, decisions, accepted commands
// Common option: --root <repo root> (default: current directory).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const GATE_KINDS = ["spec", "threat", "design", "prototype", "plan", "pr", "staging", "production", "gxp", "other"];
const STEPS = ["info", "phase", "red", "green", "refactor", "scan", "review", "verify", "gate", "error", "done"];
const DECISIONS = ["approve", "changes"];
const MAX_EVENTS = 200;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.~:@+-]{0,99}$/;
const SECRET = /(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|sk-[A-Za-z0-9-]{20,}|xox[abprs]-|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|eyJ[A-Za-z0-9_-]{10,}\.eyJ)/;

/** Command types the Control Room may queue, with their parameter validators. Production is never a command. */
const COMMANDS = {
  "start-feature": { name: (v) => typeof v === "string" && /^[\p{L}\p{N} ,.'()&/-]{1,80}$/u.test(v), intent: (v) => v === undefined || (typeof v === "string" && v.length <= 4000) },
  "rerun-verify": { branch: (v) => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(v) && !v.includes("..") },
  "release-staging": { version: (v) => typeof v === "string" && /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v) },
};
const FREE_TEXT = { "start-feature": ["intent"] };

const dir = (root, ...parts) => join(root, ".sdlc", "control-room", ...parts);
const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
const now = () => new Date().toISOString();

export function ensureLayout(root) {
  for (const sub of ["outbox", "inbox", "gates", "questions", "runs"]) mkdirSync(dir(root, sub), { recursive: true });
  const ignore = dir(root, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "outbox/\ninbox/\nlogs/\nrunner.lock\n", "utf8");
}

function checkId(value, label = "id") {
  if (typeof value !== "string" || !ID.test(value)) throw new Error(`invalid ${label} '${value}': letters, digits and _ . ~ : @ + - only, max 100`);
  return value;
}

export function validateText(value, max) {
  const text = String(value ?? "");
  if (text.length > max) throw new Error(`text too long (${text.length} > ${max})`);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new Error("text contains control characters");
  if (SECRET.test(text)) throw new Error("text looks like it contains a secret; the Control Room never stores secrets");
  return text;
}

function checkLinks(links = {}) {
  const out = {};
  for (const [key, url] of Object.entries(links)) {
    checkId(key, "link name");
    const ok = typeof url === "string" && (/^https:\/\/[^\s]+$/.test(url) || /^(?![a-z][a-z0-9+.-]*:)(?!\/)[\w./#-]+$/i.test(url)) && !url.includes("..");
    if (!ok) throw new Error(`invalid link '${key}': use https:// or a repo-relative path`);
    out[key] = validateText(url, 500);
  }
  return out;
}

/** Queues a db document for the next sync; one file per path, the latest write wins. */
function enqueue(root, path, data) {
  const name = createHash("sha256").update(path).digest("hex").slice(0, 16) + ".json";
  writeJson(dir(root, "outbox", name), { path, data: { ...data, updatedAt: now() } });
}

export function listOutbox(root) {
  return readdirSync(dir(root, "outbox")).filter((f) => f.endsWith(".json")).sort()
    .map((f) => readJson(dir(root, "outbox", f)));
}

export function ack(root, paths) {
  for (const f of readdirSync(dir(root, "outbox")).filter((n) => n.endsWith(".json"))) {
    if (paths.includes(readJson(dir(root, "outbox", f)).path)) rmSync(dir(root, "outbox", f));
  }
}

export function upsertFeature(root, { id, name, phase, status: state, links }) {
  checkId(id);
  const doc = { name: validateText(name, 120), phase: validateText(phase, 10), status: validateText(state, 40), links: checkLinks(links) };
  writeJson(dir(root, `feature-${id}.json`), doc);
  enqueue(root, `features/${id}`, doc);
  return doc;
}

export function upsertRun(root, { id, trigger, branch, status: state, cost }) {
  checkId(id);
  const file = dir(root, "runs", `${id}.json`);
  const doc = { events: [], ...readJson(file, {}), trigger: validateText(trigger ?? "manual", 40), branch: validateText(branch ?? "", 120), status: validateText(state ?? "running", 40) };
  if (cost !== undefined) doc.cost = validateText(cost, 40);
  doc.startedAt ??= now();
  if (["done", "failed", "waiting"].includes(doc.status)) doc.endedAt = now();
  writeJson(file, doc);
  enqueue(root, `runs/${id}`, doc);
  return doc;
}

export function recordEvent(root, { run, phase, unit, step, message }) {
  checkId(run, "run");
  if (!STEPS.includes(step)) throw new Error(`invalid step '${step}' (${STEPS.join(", ")})`);
  const file = dir(root, "runs", `${run}.json`);
  const doc = readJson(file, { trigger: "manual", branch: "", status: "running", startedAt: now(), events: [] });
  doc.events.push({ at: now(), phase: validateText(phase, 10), unit: unit ? checkId(unit, "unit") : undefined, step, message: validateText(message, 300) });
  doc.events = doc.events.slice(-MAX_EVENTS);
  writeJson(file, doc);
  enqueue(root, `runs/${run}`, doc);
  return doc;
}

export function createGate(root, { id, kind, phase, summary, links, feature }) {
  checkId(id);
  if (!GATE_KINDS.includes(kind)) throw new Error(`invalid kind '${kind}' (${GATE_KINDS.join(", ")})`);
  const doc = { kind, phase: validateText(phase, 10), summary: validateText(summary, 1000), links: checkLinks(links), feature: feature ? checkId(feature, "feature") : null, status: "pending", createdAt: now() };
  writeJson(dir(root, "gates", `${id}.json`), doc);
  enqueue(root, `gates/${id}`, doc);
  return doc;
}

export function createQuestion(root, { id, area, prompt, options, recommend, consequences = {} }) {
  checkId(id);
  const ids = Object.keys(options ?? {});
  if (ids.length < 2) throw new Error("a question needs at least two options");
  const doc = {
    area: validateText(area, 60), prompt: validateText(prompt, 500),
    options: ids.map((o) => ({ id: checkId(o, "option id"), text: validateText(options[o], 200), consequences: validateText(consequences[o] ?? "", 500) })),
    recommend: recommend ? checkId(recommend, "recommend") : null, status: "open", createdAt: now(),
  };
  if (doc.recommend && !ids.includes(doc.recommend)) throw new Error("recommend must be one of the option ids");
  writeJson(dir(root, "questions", `${id}.json`), doc);
  enqueue(root, `questions/${id}`, doc);
  return doc;
}

/** Who may decide what. Roles come from the artifact's owner-only `config/roles` document. */
function allowed(roles, uid, kind) {
  if (!roles?.owner || typeof uid !== "string") return false;
  if (uid === roles.owner) return true;
  if (kind === "production") return false;
  if (kind === "gxp") return (roles.qa ?? []).includes(uid);
  return (roles.approvers ?? []).includes(uid);
}

/** Why a command is refused, or null when it is valid. The reason is fixed text, never echoed input. */
function commandProblem(type, params) {
  const spec = COMMANDS[type];
  if (!spec) return "unknown command type";
  if (typeof params !== "object" || params === null) return "invalid parameters";
  if (Object.keys(params).some((k) => !(k in spec))) return "invalid parameters";
  return Object.entries(spec).every(([k, ok]) => ok(params[k])) ? null : "invalid parameters";
}

/**
 * Validates votes pulled from the Control Room and records the decisions that pass.
 * Returns only what is NEW in this call: { gates, answers, commands, rejected }.
 */
export function applyInbox(root, { roles, votes }) {
  const file = dir(root, "decisions.json");
  const decisions = readJson(file, { gates: {}, answers: {}, commands: {} });
  const fresh = { gates: [], answers: [], commands: [], rejected: [] };
  const voters = Object.entries(votes ?? {});

  for (const gateFile of readdirSync(dir(root, "gates")).filter((f) => f.endsWith(".json"))) {
    const id = gateFile.slice(0, -5);
    const gate = readJson(dir(root, "gates", gateFile));
    if (gate.status !== "pending" || decisions.gates[id]) continue;
    const valid = voters
      .map(([uid, v]) => ({ uid, ...(v?.gates?.[id] ?? {}) }))
      .filter((v) => DECISIONS.includes(v.decision) && allowed(roles, v.uid, gate.kind));
    if (valid.length === 0) continue;
    const pick = valid.find((v) => v.decision === "changes") ?? valid[0];
    const record = { status: pick.decision === "approve" ? "approved" : "changes", decidedBy: pick.uid, at: String(pick.at ?? now()), comment: typeof pick.comment === "string" ? pick.comment.slice(0, 2000) : "", untrustedText: true };
    decisions.gates[id] = record;
    gate.status = record.status;
    gate.decidedBy = record.decidedBy;
    gate.decidedAt = record.at;
    writeJson(dir(root, "gates", gateFile), gate);
    enqueue(root, `gates/${id}`, gate);
    fresh.gates.push({ id, kind: gate.kind, ...record });
  }

  for (const qFile of readdirSync(dir(root, "questions")).filter((f) => f.endsWith(".json"))) {
    const id = qFile.slice(0, -5);
    const question = readJson(dir(root, "questions", qFile));
    if (question.status !== "open" || decisions.answers[id]) continue;
    const optionIds = question.options.map((o) => o.id);
    const answer = voters.map(([uid, v]) => ({ uid, ...(v?.answers?.[id] ?? {}) }))
      .find((a) => optionIds.includes(a.option) && allowed(roles, a.uid, "question"));
    if (!answer) continue;
    decisions.answers[id] = { option: answer.option, by: answer.uid, at: String(answer.at ?? now()) };
    question.status = "answered";
    question.answer = answer.option;
    writeJson(dir(root, "questions", qFile), question);
    enqueue(root, `questions/${id}`, question);
    fresh.answers.push({ id, ...decisions.answers[id], option: answer.option });
  }

  for (const [uid, v] of voters) {
    for (const [cid, command] of Object.entries(v?.commands ?? {})) {
      if (!ID.test(cid) || decisions.commands[cid] || !allowed(roles, uid, "command")) continue;
      const problem = commandProblem(command?.type, command?.params);
      if (problem) {
        // Shown on the page so the person sees why; the refused parameters are not stored.
        decisions.commands[cid] = { type: COMMANDS[command?.type] ? command.type : "unknown", by: uid, at: String(command?.at ?? now()), status: "rejected", reason: problem };
        enqueue(root, `commands/${cid}`, { type: decisions.commands[cid].type, status: "rejected", reason: problem, by: uid });
        fresh.rejected.push({ id: cid, ...decisions.commands[cid] });
        continue;
      }
      const record = { type: command.type, params: command.params, by: uid, at: String(command.at ?? now()), status: "accepted", untrustedText: (FREE_TEXT[command.type] ?? []).some((k) => command.params[k] !== undefined) };
      decisions.commands[cid] = record;
      enqueue(root, `commands/${cid}`, { type: record.type, status: record.status, by: uid });
      fresh.commands.push({ id: cid, ...record });
    }
  }

  writeJson(file, decisions);
  return fresh;
}

/** Marks an accepted command as done or failed once the runner has handled it. */
export function finishCommand(root, { id, status: state, note }) {
  checkId(id);
  if (!["done", "failed"].includes(state)) throw new Error("status must be done or failed");
  const file = dir(root, "decisions.json");
  const decisions = readJson(file, { gates: {}, answers: {}, commands: {} });
  const command = decisions.commands[id];
  if (!command) throw new Error(`unknown command '${id}'`);
  command.status = state;
  command.note = validateText(note ?? "", 300);
  writeJson(file, decisions);
  enqueue(root, `commands/${id}`, { type: command.type, status: state, by: command.by, note: command.note });
  return command;
}

export function status(root) {
  const read = (sub) => readdirSync(dir(root, sub)).filter((f) => f.endsWith(".json")).map((f) => ({ id: f.slice(0, -5), ...readJson(dir(root, sub, f)) }));
  const decisions = readJson(dir(root, "decisions.json"), { gates: {}, answers: {}, commands: {} });
  return {
    pendingGates: read("gates").filter((g) => g.status === "pending"),
    openQuestions: read("questions").filter((q) => q.status === "open"),
    decisions,
    acceptedCommands: Object.entries(decisions.commands).filter(([, c]) => c.status === "accepted").map(([id, c]) => ({ id, ...c })),
    outbox: listOutbox(root).length,
  };
}

function parse(argv) {
  const [command, ...rest] = argv;
  const opts = { link: {}, option: {}, path: [] };
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i].replace(/^--/, "");
    const value = rest[i + 1];
    i++;
    if (key === "link" || key === "option") {
      const at = value.indexOf("=");
      opts[key][value.slice(0, at)] = value.slice(at + 1);
    } else if (key === "path") opts.path.push(value);
    else opts[key] = value;
  }
  return { command, opts };
}

/** CLI entry; returns the JSON text it prints. */
export function main(argv) {
  const { command, opts } = parse(argv);
  const root = resolve(opts.root ?? process.cwd());
  ensureLayout(root);
  const out = {
    init: () => ({ ok: true }),
    feature: () => upsertFeature(root, { ...opts, links: opts.link }),
    run: () => upsertRun(root, opts),
    event: () => recordEvent(root, opts),
    gate: () => createGate(root, { ...opts, links: opts.link }),
    question: () => createQuestion(root, { ...opts, options: opts.option }),
    outbox: () => listOutbox(root),
    ack: () => { ack(root, opts.path); return { acked: opts.path.length }; },
    "command-done": () => finishCommand(root, opts),
    apply: () => applyInbox(root, readJson(resolve(opts.inbox), {})),
    status: () => status(root),
  }[command];
  if (!out) throw new Error(`unknown command '${command}' (init, feature, run, event, gate, question, outbox, ack, apply, command-done, status)`);
  return JSON.stringify(out(), null, 2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(main(process.argv.slice(2)));
  } catch (error) {
    console.error(`control-room queue: ${error.message}`);
    process.exit(1);
  }
}
