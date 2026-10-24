import assert from "node:assert/strict";
import { test } from "node:test";
import { createGithub } from "./github.mjs";

/** A fake `gh`: answers by the first matching rule and records every call. */
function fakeGh(rules) {
  const calls = [];
  const exec = (args, opts = {}) => {
    calls.push({ args, input: opts.input });
    const rule = rules.find(([match]) => match(args));
    if (!rule) return { status: 1, stdout: "", stderr: `unexpected gh ${args.join(" ")}` };
    const out = typeof rule[1] === "function" ? rule[1](args, opts) : rule[1];
    return typeof out === "string" ? { status: 0, stdout: out, stderr: "" } : out;
  };
  return { exec, calls };
}
const starts = (...prefix) => (args) => prefix.every((p, i) => args[i] === p);
const repoView = [starts("repo", "view"), JSON.stringify({ nameWithOwner: "mark/notes", url: "https://github.com/mark/notes", defaultBranchRef: { name: "main" } })];

test("roles are read from the default branch on the host, never from the working tree", () => {
  const roles = { owner: "mark", approvers: ["priya"], bot: "sdlc-bot" };
  const { exec, calls } = fakeGh([repoView, [starts("api", "repos/mark/notes/contents/.sdlc/roles.json?ref=main"), Buffer.from(JSON.stringify(roles)).toString("base64")]]);
  const gh = createGithub({ exec });
  assert.equal(gh.rolesFromDefaultBranch().owner, "mark");
  assert.ok(calls.some((c) => c.args.includes("--jq") && c.args.includes(".content")));
});

test("an explicit repository (GH_REPO) is named to gh, so no git checkout is needed", () => {
  const { exec, calls } = fakeGh([[starts("repo", "view", "mark/notes"), JSON.stringify({ nameWithOwner: "mark/notes", url: "u", defaultBranchRef: { name: "main" } })]]);
  assert.equal(createGithub({ exec, repo: "mark/notes" }).repo().name, "mark/notes");
  assert.deepEqual(calls[0].args.slice(0, 3), ["repo", "view", "mark/notes"]);
});

test("a missing roles file is a clear error", () => {
  const { exec } = fakeGh([repoView, [starts("api"), { status: 1, stdout: "", stderr: "gh: Not Found (HTTP 404)" }]]);
  assert.throws(() => createGithub({ exec }).rolesFromDefaultBranch(), /no \.sdlc\/roles\.json on main/);
});

test("opening a gate pull request passes the body on stdin, labels and reviewers as separate arguments", () => {
  const { exec, calls } = fakeGh([repoView,
    [starts("pr", "create"), "https://github.com/mark/notes/pull/7\n"],
    [starts("pr", "view"), JSON.stringify({ number: 7, url: "https://github.com/mark/notes/pull/7", headRefOid: "a".repeat(40), state: "OPEN", author: { login: "sdlc-bot" }, mergedBy: null, mergedAt: null })]]);
  const pr = createGithub({ exec }).createPullRequest({ base: "feat/notes", head: "gate/notes-spec", title: "Spec: Notes; rm -rf /", body: "# body", labels: ["sdlc:gate"], reviewers: ["mark", "priya"] });
  assert.deepEqual([pr.number, pr.headSha, pr.author], [7, "a".repeat(40), "sdlc-bot"]);
  const create = calls.find((c) => c.args[0] === "pr" && c.args[1] === "create");
  assert.equal(create.input, "# body");
  assert.deepEqual(create.args.slice(create.args.indexOf("--title"), create.args.indexOf("--title") + 2), ["--title", "Spec: Notes; rm -rf /"]);
  assert.deepEqual(create.args.filter((a, i) => create.args[i - 1] === "--reviewer"), ["mark", "priya"]);
});

test("reviews come back with login, state, reviewed commit and server time", () => {
  const lines = [
    { login: "priya", state: "APPROVED", commitId: "a".repeat(40), submittedAt: "2026-10-24T10:00:00Z", body: "" },
    { login: "mark", state: "COMMENTED", commitId: "a".repeat(40), submittedAt: "2026-10-24T10:01:00Z", body: "nice" },
  ].map((l) => JSON.stringify(l)).join("\n");
  const { exec } = fakeGh([repoView, [starts("api", "repos/mark/notes/pulls/7/reviews"), lines]]);
  const reviews = createGithub({ exec }).reviews(7);
  assert.deepEqual(reviews.map((r) => [r.login, r.state]), [["priya", "APPROVED"], ["mark", "COMMENTED"]]);
});

test("branch protection is reported as active, absent or unavailable on this plan", () => {
  const gh = (answer) => createGithub({ exec: fakeGh([repoView, [starts("api"), answer]]).exec });
  assert.equal(gh("1").branchProtection("main"), "active");
  assert.equal(gh({ status: 1, stdout: "", stderr: "Branch not protected (HTTP 404)" }).branchProtection("main"), "absent");
  assert.equal(gh({ status: 1, stdout: "", stderr: "Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)" }).branchProtection("main"), "unavailable");
});

test("issues: create, read comments, find the status issue and edit it", () => {
  const { exec, calls } = fakeGh([repoView,
    [starts("issue", "create"), "https://github.com/mark/notes/issues/12\n"],
    [starts("api", "repos/mark/notes/issues/12/comments"), JSON.stringify({ login: "mark", body: "/choose a", createdAt: "t" })],
    [starts("issue", "list"), JSON.stringify([{ number: 4, url: "https://github.com/mark/notes/issues/4" }])],
    [starts("issue", "edit"), ""]]);
  const gh = createGithub({ exec });
  assert.deepEqual(gh.createIssue({ title: "Decide", body: "b", labels: ["sdlc:decision"] }), { number: 12, url: "https://github.com/mark/notes/issues/12" });
  assert.equal(gh.issueComments(12)[0].body, "/choose a");
  assert.equal(gh.findOpenIssue("sdlc:status").number, 4);
  gh.editIssue(4, "table");
  assert.equal(calls.at(-1).input, "table");
});
