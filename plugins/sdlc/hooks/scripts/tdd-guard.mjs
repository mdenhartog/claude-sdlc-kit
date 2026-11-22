// TDD guard: blocks edits to production source files when the working tree has no
// changed or new test file yet, so a failing test has to exist before implementation.
// Disable per project with `.sdlc/tdd-guard-off` (document the reason in an ADR).
import { existsSync } from "node:fs";
import path from "node:path";
import { block, branchBase, git, isDisabled, isKitProject, readEvent, repoRoot, toPosix } from "./lib.mjs";

const SOURCE = /\.(py|ts|tsx|js|jsx|mjs)$/;
const TEST = /(^|\/)(tests?|__tests__|\.maestro|e2e)\/|(^|\/)test_[^/]+\.py$|_test\.py$|\.(test|spec)\.(ts|tsx|js|jsx|mjs)$/;
const EXEMPT = /(^|\/)(docs|deploy|scripts|\.claude|\.sdlc|\.github|fixtures|migrations|alembic\/versions)\/|(^|\/)(vite|vitest|playwright|eslint|tailwind|postcss|metro|babel|app|capacitor)\.config\.[a-z]+$|conftest\.py$|__init__\.py$/;

const event = readEvent();
const filePath = event.tool_input?.file_path;
if (!filePath) process.exit(0);

// Judge the checkout that holds the edited file (a worktree has its own working tree),
// not the directory the session was started in.
const absFile = path.resolve(event.cwd || process.cwd(), filePath);
let dir = path.dirname(absFile);
while (!existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
const root = repoRoot(dir) || repoRoot(event.cwd || dir);
if (!isKitProject(root) || isDisabled(root, "tdd-guard")) process.exit(0);

const rel = toPosix(path.relative(root, path.resolve(filePath)));
if (!SOURCE.test(rel) || TEST.test(rel) || EXEMPT.test(rel)) process.exit(0);

const changed = (git(["status", "--porcelain", "--untracked-files=all"], root) || "")
  .split("\n")
  .map((line) => line.slice(3).trim())
  .filter(Boolean);

if (changed.some((p) => TEST.test(toPosix(p)))) process.exit(0);

// A test committed earlier on this branch (the red `test:` commit) counts as well; for a unit branch
// only since it left its feature branch, so tests of units that already landed do not count.
const base = branchBase(root);
if (base) {
  const committed = (git(["diff", "--name-only", `${base}...HEAD`], root) || "").split("\n").filter(Boolean);
  if (committed.some((p) => TEST.test(toPosix(p)))) process.exit(0);
}

block(`TDD-guard (sdlc-kit): you are changing production code (${rel}) but there is no changed or new test in the working tree yet.
First write the failing test for the acceptance criterion (guardrail-pytest / guardrail-vitest-rtl), run it and show that it fails; then implement.
Is this deliberately not a TDD situation (e.g. a pure refactor with existing green tests)? Tell the user; the guard can only be switched off with .sdlc/tdd-guard-off + an ADR.`);
