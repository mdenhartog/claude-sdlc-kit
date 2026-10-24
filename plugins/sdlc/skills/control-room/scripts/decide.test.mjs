import assert from "node:assert/strict";
import { test } from "node:test";
import { decideGate, decideQuestion, parseRoles } from "./decide.mjs";

const roles = parseRoles(JSON.stringify({ owner: "mark", approvers: ["priya"], qa: ["sam"], bot: "sdlc-bot" }));
const SHA = "a".repeat(40);
const OLD = "b".repeat(40);
const review = (login, state, extra = {}) => ({ login, state, commitId: SHA, submittedAt: "2026-10-24T10:00:00Z", body: "", ...extra });
const gate = (kind, extra = {}) => ({ kind, headSha: SHA, author: "sdlc-bot", ...extra });

test("roles: owner required, logins validated, bot must differ from owner", () => {
  assert.throws(() => parseRoles(JSON.stringify({ approvers: ["priya"] })), /owner/);
  assert.throws(() => parseRoles(JSON.stringify({ owner: "mark", approvers: ["not a login"] })), /login/);
  assert.throws(() => parseRoles(JSON.stringify({ owner: "mark", bot: "mark" })), /bot/);
  assert.throws(() => parseRoles("{"), /roles/);
  assert.deepEqual(parseRoles(JSON.stringify({ owner: "Mark" })), { owner: "mark", approvers: [], qa: [], bot: null });
});

test("an approver's approval on the reviewed commit approves an ordinary gate", () => {
  const d = decideGate(gate("spec"), [review("priya", "APPROVED")], roles);
  assert.deepEqual([d.status, d.by], ["approved", "priya"]);
});

test("a review of an older commit does not count", () => {
  const d = decideGate(gate("spec"), [review("priya", "APPROVED", { commitId: OLD })], roles);
  assert.equal(d.status, "pending");
  assert.match(d.ignored[0].why, /older version/);
});

test("request changes from an allowed person wins, with the review text as untrusted input", () => {
  const d = decideGate(gate("design"), [review("mark", "APPROVED"), review("priya", "CHANGES_REQUESTED", { body: "Contrast too low" })], roles);
  assert.deepEqual([d.status, d.by, d.comment, d.untrustedText], ["changes", "priya", "Contrast too low", true]);
});

test("only each person's latest review counts, and dismissed reviews count for nothing", () => {
  const later = { submittedAt: "2026-10-24T11:00:00Z" };
  assert.equal(decideGate(gate("spec"), [review("priya", "CHANGES_REQUESTED"), review("priya", "APPROVED", later)], roles).status, "approved");
  assert.equal(decideGate(gate("spec"), [review("priya", "APPROVED"), review("priya", "DISMISSED", later)], roles).status, "pending");
  assert.equal(decideGate(gate("spec"), [review("priya", "APPROVED"), review("priya", "COMMENTED", later)], roles).status, "approved");
});

test("production: only the owner", () => {
  const d = decideGate(gate("production"), [review("priya", "APPROVED"), review("sam", "APPROVED")], roles);
  assert.equal(d.status, "pending");
  assert.deepEqual(d.ignored.map((i) => i.login).sort(), ["priya", "sam"]);
  assert.equal(decideGate(gate("production"), [review("mark", "APPROVED")], roles).status, "approved");
});

test("GxP: the owner or QA, not an ordinary approver", () => {
  assert.equal(decideGate(gate("gxp"), [review("priya", "APPROVED")], roles).status, "pending");
  assert.equal(decideGate(gate("gxp"), [review("sam", "APPROVED")], roles).by, "sam");
});

test("the bot, the author and strangers never count", () => {
  const d = decideGate(gate("spec", { author: "priya" }), [review("sdlc-bot", "APPROVED"), review("priya", "APPROVED"), review("eve", "APPROVED")], roles);
  assert.equal(d.status, "pending");
  assert.deepEqual(d.ignored.map((i) => [i.login, i.why]).sort(), [["eve", "not allowed to decide this gate"], ["priya", "author of the pull request"], ["sdlc-bot", "the runner's own account"]]);
});

test("logins compare case-insensitively", () => {
  assert.equal(decideGate(gate("spec"), [review("Priya", "APPROVED")], roles).by, "priya");
});

test("pull request gate: approved when an allowed person merged it", () => {
  assert.equal(decideGate(gate("pr", { mergedBy: "mark" }), [], roles).status, "approved");
  assert.equal(decideGate(gate("pr", { mergedBy: "eve" }), [], roles).status, "pending");
  assert.equal(decideGate(gate("pr"), [review("priya", "CHANGES_REQUESTED", { body: "tests missing" })], roles).status, "changes");
  assert.equal(decideGate(gate("pr"), [review("priya", "APPROVED")], roles).status, "pending", "approval alone does not merge");
});

test("questions: an exact /choose with a known option from an allowed person; the latest one wins", () => {
  const q = { options: [{ id: "postgres" }, { id: "sqlite" }] };
  const c = (login, body, createdAt = "2026-10-24T10:00:00Z") => ({ login, body, createdAt });
  assert.equal(decideQuestion(q, [c("eve", "/choose postgres"), c("mark", "I think /choose sqlite"), c("mark", "/choose mysql")], roles).status, "open");
  const d = decideQuestion(q, [c("priya", "/choose postgres"), c("mark", "/choose sqlite\n", "2026-10-24T11:00:00Z"), c("sdlc-bot", "/choose postgres", "2026-10-24T12:00:00Z")], roles);
  assert.deepEqual([d.status, d.option, d.by], ["answered", "sqlite", "mark"]);
});
