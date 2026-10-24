// Control Room adapter for GitHub (skill control-room), over the `gh` CLI with argument arrays only
// (no shell). Every identity and timestamp it returns comes from the GitHub API. Bodies go over
// stdin. Runs with whatever account `gh` is logged in as - for the runner that is the bot account.
import { spawnSync } from "node:child_process";
import { parseRoles } from "./decide.mjs";

function defaultExec(args, { input } = {}) {
  const r = spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] });
  if (r.error) return { status: 1, stdout: "", stderr: String(r.error.message) };
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

const lines = (text) => text.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));

/** `repo` ("owner/name", default GH_REPO) is named explicitly; without it gh uses the git checkout in the current folder. */
export function createGithub({ exec = defaultExec, repo: repoName = process.env.GH_REPO } = {}) {
  const call = (args, opts) => {
    const r = exec(args, opts);
    if (r.status !== 0) {
      const error = new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${(r.stderr || r.stdout).trim()}`);
      error.stderr = r.stderr;
      throw error;
    }
    return r.stdout;
  };
  let repoInfo = null;
  const repo = () => {
    repoInfo ??= (() => {
      const j = JSON.parse(call(["repo", "view", ...(repoName ? [repoName] : []), "--json", "nameWithOwner,url,defaultBranchRef"]));
      return { name: j.nameWithOwner, url: j.url, branch: j.defaultBranchRef?.name ?? "main" };
    })();
    return repoInfo;
  };
  const prView = (ref) => {
    const j = JSON.parse(call(["pr", "view", String(ref), "--json", "number,url,headRefOid,state,author,mergedBy,mergedAt"]));
    return { number: j.number, url: j.url, headSha: j.headRefOid, state: j.state, author: j.author?.login ?? null, mergedBy: j.mergedBy?.login ?? null, mergedAt: j.mergedAt ?? null };
  };
  const urlNumber = (url) => Number(/\/(\d+)\s*$/.exec(url.trim())?.[1]);

  return {
    repo,
    whoami: () => call(["api", "user", "--jq", ".login"]).trim(),
    /** Roles from the default branch on the host: a file the runner can edit locally is never trusted. */
    rolesFromDefaultBranch() {
      const { name, branch } = repo();
      let content;
      try {
        content = call(["api", `repos/${name}/contents/.sdlc/roles.json?ref=${encodeURIComponent(branch)}`, "--jq", ".content"]);
      } catch (error) {
        if (/404|Not Found/i.test(error.stderr ?? error.message)) throw new Error(`no .sdlc/roles.json on ${branch}; commit it there first`);
        throw error;
      }
      return parseRoles(Buffer.from(content.replace(/\s+/g, ""), "base64").toString("utf8"));
    },
    ensureLabels(labels) {
      for (const [label, color, description] of labels) call(["label", "create", label, "--color", color, "--description", description, "--force"]);
    },
    createPullRequest({ base, head, title, body, labels = [], reviewers = [] }) {
      const url = call(["pr", "create", "--base", base, "--head", head, "--title", title, "--body-file", "-",
        ...labels.flatMap((l) => ["--label", l]), ...reviewers.flatMap((r) => ["--reviewer", r])], { input: body });
      return prView(url.trim());
    },
    pullRequest: prView,
    editPullRequest: (number, body) => call(["pr", "edit", String(number), "--body-file", "-"], { input: body }),
    commentPullRequest: (number, body) => call(["pr", "comment", String(number), "--body-file", "-"], { input: body }),
    reviews(number) {
      const out = call(["api", `repos/${repo().name}/pulls/${Number(number)}/reviews`, "--paginate",
        "--jq", ".[] | {login: .user.login, state: .state, commitId: .commit_id, submittedAt: .submitted_at, body: .body}"]);
      return lines(out);
    },
    createIssue({ title, body, labels = [] }) {
      const url = call(["issue", "create", "--title", title, "--body-file", "-", ...labels.flatMap((l) => ["--label", l])], { input: body }).trim();
      return { number: urlNumber(url), url };
    },
    issueComments(number) {
      return lines(call(["api", `repos/${repo().name}/issues/${Number(number)}/comments`, "--paginate",
        "--jq", ".[] | {login: .user.login, body: .body, createdAt: .created_at}"]));
    },
    commentIssue: (number, body) => call(["issue", "comment", String(number), "--body-file", "-"], { input: body }),
    closeIssue: (number) => call(["issue", "close", String(number)]),
    findOpenIssue(label) {
      return JSON.parse(call(["issue", "list", "--label", label, "--state", "open", "--json", "number,url", "--limit", "1"]))[0] ?? null;
    },
    editIssue: (number, body) => call(["issue", "edit", String(number), "--body-file", "-"], { input: body }),
    /** "active" (reviews required on the server), "absent" (not protected) or "unavailable" (plan does not offer it). */
    branchProtection(branch) {
      try {
        const count = Number(call(["api", `repos/${repo().name}/branches/${encodeURIComponent(branch)}/protection`, "--jq", ".required_pull_request_reviews.required_approving_review_count // 0"]).trim());
        return count > 0 ? "active" : "absent";
      } catch (error) {
        const text = error.stderr ?? error.message;
        if (/403|Upgrade to GitHub Pro/i.test(text)) return "unavailable";
        if (/404|not protected/i.test(text)) return "absent";
        throw error;
      }
    },
  };
}
