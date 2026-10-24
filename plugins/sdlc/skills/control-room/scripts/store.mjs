// Control Room local store (skill control-room): features, runs, gates, questions and decisions under
// .sdlc/control-room/ in the project. Gates, questions and decisions.json are committed (audit trail
// next to the code); logs and the runner lock are not. Feature status is always derived here from
// gates, questions and the last run step - never typed in by hand.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const GATE_KINDS = ["spec", "threat", "design", "prototype", "plan", "pr", "staging", "production", "gxp", "other"];
const STEPS = ["info", "phase", "red", "green", "refactor", "scan", "review", "verify", "gate", "error", "done"];
const KIND_NOUN = { spec: "the spec", threat: "the threat model", design: "the design", prototype: "the prototype", plan: "the plan", pr: "the pull request", staging: "the staging release", production: "the production release", gxp: "the validation evidence", other: "this step" };
const MAX_EVENTS = 200;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.~:@+-]{0,99}$/;
const SECRET = /(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|sk-[A-Za-z0-9-]{20,}|xox[abprs]-|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|eyJ[A-Za-z0-9_-]{10,}\.eyJ)/;

const dir = (root, ...parts) => join(root, ".sdlc", "control-room", ...parts);
const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
const now = () => new Date().toISOString();
const list = (root, sub) => readdirSync(dir(root, sub)).filter((f) => f.endsWith(".json")).sort().map((f) => ({ id: f.slice(0, -5), ...readJson(dir(root, sub, f)) }));

export function ensureLayout(root) {
  for (const sub of ["features", "gates", "questions", "runs"]) mkdirSync(dir(root, sub), { recursive: true });
  const ignore = dir(root, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "logs/\nrunner.lock\n", "utf8");
}

export function checkId(value, label = "id") {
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

function textList(items, label, max = 200) {
  const arr = items ?? [];
  if (!Array.isArray(arr) || arr.length > 8) throw new Error(`${label}: at most 8 items`);
  return arr.map((t) => validateText(t, max));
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

const feature = (root, id) => readJson(dir(root, "features", `${id}.json`), null);
const saveFeature = (root, id, doc) => writeJson(dir(root, "features", `${id}.json`), doc);

function assertFree(root, featureId) {
  const busy = list(root, "gates").find((g) => g.feature === featureId && g.status === "pending")
    ?? list(root, "questions").find((q) => q.feature === featureId && q.status === "open");
  if (busy) throw new Error(`feature '${featureId}' already waits for '${busy.id}'; decide that first`);
}

export function upsertFeature(root, { id, name, phase, summary }) {
  checkId(id);
  const doc = { ...(feature(root, id) ?? {}), name: validateText(name, 120), phase: validateText(phase, 10) };
  if (summary !== undefined) doc.summary = validateText(summary, 500);
  saveFeature(root, id, doc);
  return doc;
}

export function recordEvent(root, { run, feature: featureId, phase, unit, step, message }) {
  checkId(run, "run");
  if (!STEPS.includes(step)) throw new Error(`invalid step '${step}' (${STEPS.join(", ")})`);
  const file = dir(root, "runs", `${run}.json`);
  const doc = readJson(file, { feature: featureId ? checkId(featureId, "feature") : null, startedAt: now(), events: [] });
  doc.events.push({ at: now(), phase: validateText(phase, 10), unit: unit ? checkId(unit, "unit") : undefined, step, message: validateText(message, 300) });
  doc.events = doc.events.slice(-MAX_EVENTS);
  writeJson(file, doc);
  return doc;
}

export function createGate(root, { id, feature: featureId, kind, phase, title, summary, highlights, checks, links }) {
  checkId(id);
  checkId(featureId, "feature");
  const f = feature(root, featureId);
  if (!f) throw new Error(`unknown feature '${featureId}'; record it first`);
  if (!GATE_KINDS.includes(kind)) throw new Error(`invalid kind '${kind}' (${GATE_KINDS.join(", ")})`);
  if (!title || !String(title).trim()) throw new Error("a gate needs a title that says in plain words what is decided");
  assertFree(root, featureId);
  const doc = {
    feature: featureId, kind, phase: validateText(phase, 10), title: validateText(title, 200), summary: validateText(summary ?? "", 1000),
    highlights: textList(highlights, "highlights"), checks: textList(checks, "checks"), links: checkLinks(links),
    status: "pending", host: null, createdAt: now(),
  };
  writeJson(dir(root, "gates", `${id}.json`), doc);
  saveFeature(root, featureId, { ...f, phase: doc.phase });
  return doc;
}

export function createQuestion(root, { id, feature: featureId, phase, area, prompt, context, options, consequences = {}, recommend }) {
  checkId(id);
  checkId(featureId, "feature");
  const f = feature(root, featureId);
  if (!f) throw new Error(`unknown feature '${featureId}'; record it first`);
  const ids = Object.keys(options ?? {});
  if (ids.length < 2) throw new Error("a question needs at least two options");
  if (recommend && !ids.includes(recommend)) throw new Error("recommend must be one of the option ids");
  assertFree(root, featureId);
  const doc = {
    feature: featureId, phase: validateText(phase, 10), area: validateText(area, 60), prompt: validateText(prompt, 300), context: validateText(context ?? "", 1000),
    options: ids.map((o) => ({ id: checkId(o, "option id"), text: validateText(options[o], 200), consequences: validateText(consequences[o] ?? "", 500) })),
    recommend: recommend ?? null, status: "open", host: null, createdAt: now(),
  };
  writeJson(dir(root, "questions", `${id}.json`), doc);
  return doc;
}

/** Links a gate or question to its pull request / issue on the Git host. */
export function attachHost(root, type, id, { number, url, headSha }) {
  const file = dir(root, type === "gate" ? "gates" : "questions", `${checkId(id)}.json`);
  const doc = readJson(file, null);
  if (!doc) throw new Error(`unknown ${type} '${id}'`);
  doc.host = { number: Number(number), url: validateText(url, 500), ...(headSha ? { headSha: String(headSha) } : {}) };
  writeJson(file, doc);
  return doc;
}

function decisions(root) {
  return readJson(dir(root, "decisions.json"), { gates: {}, answers: {} });
}

/** Records a gate decision once; returns the gate, or null when it was already decided. */
export function recordDecision(root, id, decision) {
  const file = dir(root, "gates", `${checkId(id)}.json`);
  const gate = readJson(file, null);
  const all = decisions(root);
  if (!gate || gate.status !== "pending" || all.gates[id]) return null;
  const entry = { status: decision.status, by: decision.by, at: decision.at ?? now(), sha: gate.host?.headSha ?? null, pr: gate.host?.number ?? null };
  if (decision.status === "changes") Object.assign(entry, { comment: String(decision.comment ?? ""), untrustedText: true });
  all.gates[id] = entry;
  writeJson(dir(root, "decisions.json"), all);
  gate.status = decision.status === "approved" ? "approved" : "changes";
  gate.decidedBy = entry.by;
  gate.decidedAt = entry.at;
  writeJson(file, gate);
  return gate;
}

export function recordAnswer(root, id, answer) {
  const file = dir(root, "questions", `${checkId(id)}.json`);
  const question = readJson(file, null);
  const all = decisions(root);
  if (!question || question.status !== "open" || all.answers[id]) return null;
  all.answers[id] = { option: answer.option, by: answer.by, at: answer.at ?? now(), issue: question.host?.number ?? null };
  writeJson(dir(root, "decisions.json"), all);
  question.status = "answered";
  question.answer = answer.option;
  writeJson(file, question);
  return question;
}

/** The one place where a feature's status sentence comes from. */
export function featureStatus(root, featureId) {
  const f = feature(root, featureId);
  if (!f) return null;
  const gates = list(root, "gates").filter((g) => g.feature === featureId);
  const pending = gates.find((g) => g.status === "pending");
  if (pending) return { status: `Waiting for approval of ${KIND_NOUN[pending.kind]}`, url: pending.host?.url ?? null };
  const question = list(root, "questions").find((q) => q.feature === featureId && q.status === "open");
  if (question) return { status: `Waiting for a decision: ${question.prompt}`, url: question.host?.url ?? null };
  const last = gates.sort((a, b) => String(b.decidedAt).localeCompare(String(a.decidedAt)))[0];
  const run = list(root, "runs").filter((r) => r.feature === featureId).sort((a, b) => String(b.events.at(-1)?.at).localeCompare(String(a.events.at(-1)?.at)))[0];
  const lastEvent = run?.events.at(-1);
  if (last?.status === "changes" && (!lastEvent || String(lastEvent.at) < String(last.decidedAt))) return { status: `Claude is reworking ${KIND_NOUN[last.kind]} after review`, url: last.host?.url ?? null };
  if (lastEvent) return { status: `Working on its own: ${lastEvent.message}`, url: null };
  return { status: "Not started", url: null };
}

export function status(root) {
  const features = list(root, "features").map((f) => ({ id: f.id, name: f.name, phase: f.phase, ...featureStatus(root, f.id) }));
  return {
    features,
    pendingGates: list(root, "gates").filter((g) => g.status === "pending"),
    openQuestions: list(root, "questions").filter((q) => q.status === "open"),
    decisions: decisions(root),
  };
}
