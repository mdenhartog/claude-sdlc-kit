// Verifies a validation package (pnpm gxp:verify <package-dir>): every file listed in
// manifest.json exists with the recorded SHA-256 and size, and no unlisted file was added.
import { existsSync, statSync } from "node:fs";
import path from "node:path";

import { listFiles, readJson, sha256File } from "./lib.mjs";

const dir = process.argv[2];
if (!dir || !existsSync(path.join(dir, "manifest.json"))) {
  console.error("Usage: pnpm gxp:verify validation/packages/<run-id>");
  process.exit(1);
}
const manifest = readJson(path.join(dir, "manifest.json"));
const problems = [];
for (const entry of manifest.files) {
  const file = path.join(dir, entry.path);
  if (!existsSync(file)) problems.push(`missing: ${entry.path}`);
  else if (statSync(file).size !== entry.bytes || sha256File(file) !== entry.sha256) problems.push(`altered: ${entry.path}`);
}
const listed = new Set(manifest.files.map((f) => f.path));
for (const file of listFiles(dir)) {
  const rel = path.relative(dir, file).split(path.sep).join("/");
  if (rel !== "manifest.json" && !listed.has(rel)) problems.push(`not in manifest: ${rel}`);
}
if (problems.length > 0) {
  console.error(`Package ${manifest.runId} FAILED verification:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`Package ${manifest.runId} verified: ${manifest.files.length} files, all SHA-256 hashes match.`);
