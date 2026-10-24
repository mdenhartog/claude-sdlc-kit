import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRoles } from "./decide.mjs";
import { gateBody, gateMarker, phaseTrail, questionBody, recordedComment, statusBody } from "./render.mjs";

const roles = parseRoles(JSON.stringify({ owner: "mark", approvers: ["priya"], qa: ["sam"], bot: "sdlc-bot" }));
const spec = { id: "g-notes-spec", kind: "spec", phase: "1", title: "Approve the spec for Notes?", summary: "What users can do with notes.",
  highlights: ["Create a note with a title and text", "Notes are private to their author"], checks: ["Every criterion traces to INT-001"], links: { intent: "docs/intent/INT-001-notes.md" } };
const feature = { id: "notes", name: "Notes", phase: "1" };

test("a gate pull request says what is decided, what is in it, what was checked and what each choice does", () => {
  const body = gateBody(spec, feature, roles);
  assert.match(body, /## What you decide\nApprove the spec for Notes\?/);
  assert.match(body, /- Create a note with a title and text/);
  assert.match(body, /- ✅ Every criterion traces to INT-001/);
  assert.match(body, /\*\*Approve\*\* → Threat model and UX review \(phase 2\) start/);
  assert.match(body, /\*\*Request changes\*\* → Claude revises the spec/);
  assert.match(body, /@mark or @priya/);
  assert.ok(body.includes(gateMarker("g-notes-spec")));
});

test("the trail shows where the feature is in the flow", () => {
  const trail = phaseTrail("3");
  assert.match(trail, /✓ 2 Threat model/);
  assert.match(trail, /\*\*● 3 Design\*\*/);
  assert.match(trail, /○ 4 Plan/);
});

test("production names version and environment and says only the owner decides", () => {
  const body = gateBody({ id: "g-prod", kind: "production", phase: "9", title: "Release 1.4.0 to production?", summary: "Staging green.", highlights: [], checks: [] }, feature, roles);
  assert.match(body, /Only @mark decides/);
  assert.match(body, /production/i);
  assert.doesNotMatch(body, /@priya/);
});

test("GxP gates name QA and keep signatures in the QMS", () => {
  const body = gateBody({ id: "g-gxp", kind: "gxp", phase: "7", title: "Accept validation evidence?", summary: "s", highlights: [], checks: [] }, feature, roles);
  assert.match(body, /@mark or QA \(@sam\)/);
  assert.match(body, /QMS/);
});

test("the phase-8 gate asks for a merge by a person, not an approval", () => {
  const body = gateBody({ id: "g-pr", kind: "pr", phase: "8", title: "Merge Notes into main?", summary: "s", highlights: [], checks: [] }, feature, roles);
  assert.match(body, /\*\*Merge\*\* this pull request yourself/);
});

test("repo paths become links to the file on the default branch; other links stay as https", () => {
  const body = gateBody(spec, feature, roles, { repoUrl: "https://github.com/mdenhartog/notes", branch: "main" });
  assert.match(body, /\[intent\]\(https:\/\/github\.com\/mdenhartog\/notes\/blob\/main\/docs\/intent\/INT-001-notes\.md\)/);
});

test("text from runs is escaped so it cannot inject markup or mentions", () => {
  const body = gateBody({ ...spec, highlights: ["<img src=x onerror=alert(1)> @everyone"] }, feature, roles);
  assert.doesNotMatch(body, /<img/);
  assert.doesNotMatch(body, /@everyone/);
});

test("a question lists the options with the recommendation first and the exact reply", () => {
  const body = questionBody({ id: "q1", prompt: "Where are invoice files kept?", context: "The threat model depends on it.", recommend: "bucket",
    options: [{ id: "db", text: "In PostgreSQL", consequences: "simple, grows the database" }, { id: "bucket", text: "Object storage", consequences: "cheap, one more service" }] }, feature, roles);
  assert.ok(body.indexOf("`bucket`") < body.indexOf("`db`"));
  assert.match(body, /recommended/);
  assert.match(body, /`\/choose bucket`/);
});

test("the status issue lists each feature with its phase and what it waits for", () => {
  const body = statusBody([{ id: "notes", name: "Notes", phase: "1", status: "Waiting for your approval of the spec", url: "https://github.com/o/r/pull/3" }]);
  assert.match(body, /\| Notes \| 1 Spec \| Waiting for your approval of the spec \| \[open\]\(https:\/\/github\.com\/o\/r\/pull\/3\) \|/);
});

test("the confirmation comment states the decision, the commit and what happens next", () => {
  const text = recordedComment({ kind: "spec" }, { status: "approved", by: "priya", at: "2026-10-24T10:00:00Z" }, "a".repeat(40));
  assert.match(text, /Approved by @priya/);
  assert.match(text, /aaaaaaa/);
  assert.match(text, /Next: Threat model/);
});
