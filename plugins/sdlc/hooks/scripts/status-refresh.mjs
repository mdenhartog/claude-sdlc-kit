// Keeps docs/STATUS.md current (skill `status`): after Git commands that change what is being built
// (worktree, branch, commit, merge, switch, checkout, pull requests) and when Claude stops. It only
// runs the project's own `scripts/status.mjs`, never blocks and never fails the turn.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { isDisabled, isKitProject, readEvent, repoRoot } from "./lib.mjs";

const CHANGES_STATUS = /\b(?:git\s+(?:-C\s+\S+\s+)?(?:worktree|branch|commit|merge|rebase|switch|checkout|push|pull)|gh\s+pr)\b/;

const event = readEvent();
if (event.tool_name === "Bash" && !CHANGES_STATUS.test(event.tool_input?.command ?? "")) process.exit(0);

const root = repoRoot(event.cwd || process.cwd());
if (!isKitProject(root) || isDisabled(root, "status-refresh")) process.exit(0);
const script = path.join(root, "scripts", "status.mjs");
if (!existsSync(script)) process.exit(0);

// --no-prs keeps the hook fast and offline; the pull-request column is filled by `node scripts/status.mjs`.
spawnSync("node", [script, "--root", root, "--quiet", "--no-prs"], { stdio: "ignore", timeout: 20_000 });
process.exit(0);
