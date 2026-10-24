// Control Room decision rules (skill control-room). Pure functions: they turn what the Git host
// reports (reviews, merges, comments - with server-side identity and timestamps) into decisions,
// using the roles file read from the default branch on the host. Nothing here trusts a local file
// the runner could have written.

const LOGIN = /^[a-z0-9](?:[a-z0-9-]{0,38})$/;
const CHOOSE = /^\/choose ([A-Za-z0-9_.~:@+-]{1,100})$/;

const norm = (login) => String(login ?? "").trim().toLowerCase();

/** Parses and validates `.sdlc/roles.json` (GitHub logins). Throws on anything unexpected. */
export function parseRoles(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error("roles file is not valid JSON"); }
  if (!raw || typeof raw !== "object") throw new Error("roles file must be a JSON object");
  const one = (v, label) => {
    const login = norm(v);
    if (!LOGIN.test(login)) throw new Error(`invalid ${label} login '${v}'`);
    return login;
  };
  if (!raw.owner) throw new Error("roles file needs an owner");
  const roles = {
    owner: one(raw.owner, "owner"),
    approvers: (raw.approvers ?? []).map((l) => one(l, "approver")),
    qa: (raw.qa ?? []).map((l) => one(l, "QA")),
    bot: raw.bot ? one(raw.bot, "bot") : null,
  };
  if (roles.bot && roles.bot === roles.owner) throw new Error("the bot account must differ from the owner");
  return roles;
}

/** Who may decide a gate of this kind (or a question). */
export function mayDecide(roles, login, kind) {
  const who = norm(login);
  if (!roles?.owner || !who || who === roles.bot) return false;
  if (who === roles.owner) return true;
  if (kind === "production") return false;
  if (kind === "gxp") return roles.qa.includes(who);
  return roles.approvers.includes(who);
}

/**
 * Decides a gate from the host's reviews.
 * gate: { kind, headSha, author, mergedBy? }; reviews: [{ login, state, commitId, submittedAt, body }].
 * Returns { status: "pending" | "approved" | "changes", by?, at?, comment?, untrustedText?, ignored: [{ login, why }] }.
 */
export function decideGate(gate, reviews, roles) {
  const ignored = [];
  const latest = new Map();
  for (const r of [...reviews].sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)))) {
    if (!["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(r.state)) continue; // comments do not change a decision
    latest.set(norm(r.login), r);
  }
  const counted = [];
  for (const [login, r] of latest) {
    if (r.state === "DISMISSED") continue;
    let why = null;
    if (roles.bot && login === roles.bot) why = "the runner's own account";
    else if (login === norm(gate.author)) why = "author of the pull request";
    else if (!mayDecide(roles, login, gate.kind)) why = "not allowed to decide this gate";
    else if (r.commitId !== gate.headSha) why = "reviewed an older version; review the latest commit";
    if (why) ignored.push({ login, why });
    else counted.push({ ...r, login });
  }
  const changes = counted.find((r) => r.state === "CHANGES_REQUESTED");
  if (changes) return { status: "changes", by: changes.login, at: changes.submittedAt, comment: String(changes.body ?? "").slice(0, 4000), untrustedText: true, ignored };
  if (gate.kind === "pr") {
    // The phase-8 gate is the merge itself, done by a person who may decide it.
    const merger = norm(gate.mergedBy);
    if (merger && mayDecide(roles, merger, "pr") && merger !== norm(gate.author)) return { status: "approved", by: merger, at: gate.mergedAt ?? null, ignored };
    if (merger) ignored.push({ login: merger, why: "merged by someone who may not decide this gate" });
    return { status: "pending", ignored };
  }
  const approval = counted.find((r) => r.state === "APPROVED");
  if (approval) return { status: "approved", by: approval.login, at: approval.submittedAt, ignored };
  return { status: "pending", ignored };
}

/**
 * Decides a decision question from issue comments: exactly `/choose <option-id>` from the owner or an
 * approver; the latest valid choice wins. comments: [{ login, body, createdAt }].
 */
export function decideQuestion(question, comments, roles) {
  const ids = new Set(question.options.map((o) => o.id));
  const ignored = [];
  let pick = null;
  for (const c of [...comments].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))) {
    const m = CHOOSE.exec(String(c.body ?? "").trim());
    if (!m) continue;
    const login = norm(c.login);
    if (!mayDecide(roles, login, "question")) { ignored.push({ login, why: "not allowed to answer" }); continue; }
    if (!ids.has(m[1])) { ignored.push({ login, why: `unknown option '${m[1]}'` }); continue; }
    pick = { option: m[1], by: login, at: c.createdAt };
  }
  return pick ? { status: "answered", ...pick, ignored } : { status: "open", ignored };
}
