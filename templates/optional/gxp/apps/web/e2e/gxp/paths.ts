import path from "node:path";

// apps/web/e2e/gxp → repository root
export const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..", "..");
export const VALIDATION_DIR = path.join(REPO_ROOT, "validation");
export const RUNS_DIR = path.join(VALIDATION_DIR, "evidence", "runs");
