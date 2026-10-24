import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { main } from "./control-room.mjs";
import { parseRoles } from "./decide.mjs";

const SHA1 = "1".repeat(40);
const SHA2 = "2".repeat(40);

/** In-memory GitHub with the adapter's interface. */
function fakeGithub({ roles = { owner: "mark", approvers: ["priya"], qa: ["sam"], bot: "sdlc-bot" }, whoami = "sdlc-bot", protection = "active" } = {}) {
  const state = { prs: new Map(), issues: new Map(), reviews: new Map(), comments: new Map(), next: 1, labels: new Set() };
  const gh = {
    state,
    repo: () => ({ name: "mark/notes", url: "https://github.com/mark/notes", branch: "main" }),
    whoami: () => whoami,
    rolesFromDefaultBranch: () => parseRoles(JSON.stringify(roles)),
    ensureLabels: (labels) => labels.forEach(([l]) => state.labels.add(l)),
    createPullRequest: (p) => {
      const n = state.next++;
      const pr = { number: n, url: `https://github.com/mark/notes/pull/${n}`, headSha: SHA1, state: "OPEN", author: whoami, mergedBy: null, mergedAt: null, ...p };
      state.prs.set(n, pr);
      return pr;
    },
    pullRequest: (n) => state.prs.get(Number(n)),
    editPullRequest: (n, body) => { state.prs.get(Number(n)).body = body; },
    commentPullRequest: (n, body) => { (state.comments.get(n) ?? state.comments.set(n, []).get(n)).push({ login: whoami, body }); },
    reviews: (n) => state.reviews.get(Number(n)) ?? [],
    createIssue: ({ title, body, labels }) => {
      const n = state.next++;
      state.issues.set(n, { number: n, url: `https://github.com/mark/notes/issues/${n}`, title, body, labels, open: true });
      return { number: n, url: `https://github.com/mark/notes/issues/${n}` };
    },
    issueComments: (n) => (state.comments.get(Number(n)) ?? []).map((c) => ({ createdAt: "2026-10-24T10:00:00Z", ...c })),
    commentIssue: (n, body) => { (state.comments.get(n) ?? state.comments.set(n, []).get(n)).push({ login: whoami, body }); },
    closeIssue: (n) => { state.issues.get(Number(n)).open = false; },
    findOpenIssue: (label) => [...state.issues.values()].find((i) => i.open && i.labels.includes(label)) ?? null,
    editIssue: (n, body) => { state.issues.get(Number(n)).body = body; },
    branchProtection: () => protection,
  };
  return gh;
}

let root;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "cr-cli-")); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const run = (gh, ...argv) => JSON.parse(main([...argv, "--root", root], { gh }));

function openSpecGate(gh) {
  run(gh, "feature", "--id", "notes", "--name", "Notes", "--phase", "1");
  return run(gh, "gate", "open", "--id", "g-notes-spec", "--feature", "notes", "--kind", "spec", "--phase", "1", "--title", "Approve the spec for Notes?",
    "--summary", "What users can do with notes.", "--highlight", "Create a note", "--check", "Traces to INT-001", "--link", "spec=docs/specs/notes.md",
    "--base", "feat/notes", "--head", "gate/notes-spec");
}

test("opening a gate creates one pull request for the right people and lists it on the status issue", () => {
  const gh = fakeGithub();
  const out = openSpecGate(gh);
  assert.equal(out.url, "https://github.com/mark/notes/pull/1");
  const pr = gh.state.prs.get(1);
  assert.deepEqual(pr.reviewers, ["mark", "priya"]);
  assert.deepEqual(pr.labels, ["sdlc:gate", "sdlc:spec"]);
  assert.match(pr.title, /^Spec gate · Notes: Approve the spec for Notes\?$/);
  assert.match(pr.body, /## What happens next/);
  const statusIssue = gh.findOpenIssue("sdlc:status");
  assert.match(statusIssue.body, /\| Notes \| 1 Spec \| Waiting for approval of the spec \| \[open\]\(https:\/\/github\.com\/mark\/notes\/pull\/1\) \|/);
});

test("production gates request only the owner; the bot is never a reviewer", () => {
  const gh = fakeGithub({ roles: { owner: "mark", approvers: ["priya", "sdlc-bot"], bot: "sdlc-bot" } });
  run(gh, "feature", "--id", "notes", "--name", "Notes", "--phase", "9");
  run(gh, "gate", "open", "--id", "g-prod", "--feature", "notes", "--kind", "production", "--phase", "9", "--title", "Release 1.4.0 to production?", "--base", "main", "--head", "release/1.4.0");
  assert.deepEqual(gh.state.prs.get(1).reviewers, ["mark"]);
});

test("check: an approval on the current commit is recorded, confirmed on the pull request and frees the feature", () => {
  const gh = fakeGithub();
  openSpecGate(gh);
  gh.state.reviews.set(1, [{ login: "priya", state: "APPROVED", commitId: SHA1, submittedAt: "2026-10-24T10:00:00Z", body: "" }]);
  const out = run(gh, "gate", "check");
  assert.deepEqual(out.decided.map((d) => [d.id, d.status, d.by]), [["g-notes-spec", "approved", "priya"]]);
  assert.match(gh.state.comments.get(1)[0].body, /Approved by @priya on commit `1111111`/);
  assert.equal(run(gh, "status").pendingGates.length, 0);
  assert.deepEqual(run(gh, "gate", "check").decided, [], "nothing happens twice");
});

test("check: new commits after a review make the review stale; the gate keeps waiting and says why", () => {
  const gh = fakeGithub();
  openSpecGate(gh);
  gh.state.reviews.set(1, [{ login: "priya", state: "APPROVED", commitId: SHA1, submittedAt: "t", body: "" }]);
  gh.state.prs.get(1).headSha = SHA2;
  const out = run(gh, "gate", "check");
  assert.deepEqual(out.decided, []);
  assert.match(out.waiting[0].ignored[0].why, /older version/);
});

test("check: an approver's approval of a production gate is not a decision", () => {
  const gh = fakeGithub();
  run(gh, "feature", "--id", "notes", "--name", "Notes", "--phase", "9");
  run(gh, "gate", "open", "--id", "g-prod", "--feature", "notes", "--kind", "production", "--phase", "9", "--title", "Release 1.4.0?", "--base", "main", "--head", "release/1.4.0");
  gh.state.reviews.set(1, [{ login: "priya", state: "APPROVED", commitId: SHA1, submittedAt: "t", body: "" }]);
  assert.deepEqual(run(gh, "gate", "check").decided, []);
});

test("the phase-8 gate uses the existing feature pull request and is decided by a merge", () => {
  const gh = fakeGithub();
  run(gh, "feature", "--id", "notes", "--name", "Notes", "--phase", "8");
  const featurePr = gh.createPullRequest({ base: "main", head: "feat/notes", title: "feat: notes", body: "", labels: [], reviewers: [] });
  run(gh, "gate", "open", "--id", "g-notes-pr", "--feature", "notes", "--kind", "pr", "--phase", "8", "--title", "Merge Notes into main?", "--pr", String(featurePr.number));
  assert.match(gh.state.prs.get(featurePr.number).body, /\*\*Merge\*\* this pull request yourself/);
  Object.assign(gh.state.prs.get(featurePr.number), { state: "MERGED", mergedBy: "mark", mergedAt: "2026-10-24T12:00:00Z" });
  assert.deepEqual(run(gh, "gate", "check").decided.map((d) => [d.status, d.by]), [["approved", "mark"]]);
});

test("questions: an issue with the options; a valid /choose is recorded, confirmed and closes the issue", () => {
  const gh = fakeGithub();
  run(gh, "feature", "--id", "invoices", "--name", "Invoices", "--phase", "2");
  const q = run(gh, "question", "open", "--id", "q-storage", "--feature", "invoices", "--phase", "2", "--area", "data", "--prompt", "Where are invoice files kept?",
    "--option", "bucket=Object storage", "--option", "db=In PostgreSQL", "--consequence", "bucket=cheap", "--recommend", "bucket");
  gh.state.comments.set(q.number, [{ login: "eve", body: "/choose db" }, { login: "priya", body: "/choose bucket" }]);
  const out = run(gh, "question", "check");
  assert.deepEqual(out.answered.map((a) => [a.id, a.option, a.by]), [["q-storage", "bucket", "priya"]]);
  assert.match(gh.state.comments.get(q.number).at(-1).body, /`bucket` chosen by @priya/);
  assert.equal(gh.state.issues.get(q.number).open, false);
});

test("doctor: reports who the runner is, the roles file and server-side protection", () => {
  const ok = run(fakeGithub(), "doctor");
  assert.equal(ok.ok, true);
  assert.ok(ok.checks.some((c) => c.level === "ok" && /runs as the bot account @sdlc-bot/.test(c.text)));
  const asOwner = run(fakeGithub({ whoami: "mark", protection: "unavailable" }), "doctor");
  assert.ok(asOwner.checks.some((c) => c.level === "warn" && /cannot approve/.test(c.text)));
  assert.ok(asOwner.checks.some((c) => c.level === "warn" && /not enforced by the server/.test(c.text)));
});
