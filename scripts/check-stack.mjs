#!/usr/bin/env node
// Compares the libraries the kit depends on with their latest releases, so the kit can grow with the ecosystem.
// Works on Windows, Linux and macOS; needs network access to pypi.org and registry.npmjs.org.
//
//   node scripts/check-stack.mjs                # table of known vs latest; exit 10 when something needs attention
//   node scripts/check-stack.mjs --write        # record the latest versions as checked (after the upgrade is verified)
//   node scripts/check-stack.mjs --markdown     # the same table as Markdown only (for an issue or pull request)
//   node scripts/check-stack.mjs --add <pypi-or-npm-name> [--npm] --guardrail guardrail-x   # start tracking a library
//
// Next step after a change: skill stack-upgrade (/sdlc:update-stack).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkStack, needsAttention, recordVersions, renderReport } from "./lib/stack.mjs";
import { green, red, today, yellow } from "./lib/kit.mjs";

const { values: opts } = parseArgs({
  options: {
    write: { type: "boolean", default: false }, markdown: { type: "boolean", default: false },
    add: { type: "string" }, npm: { type: "boolean", default: false }, guardrail: { type: "string" },
  },
});
const file = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "plugins", "sdlc", "guardrails", "stack.json");
let stack = JSON.parse(readFileSync(file, "utf8"));

const fetchJson = async (url) => {
  const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
};

if (opts.add) {
  if (!opts.guardrail) throw new Error("--add needs --guardrail <name> (the guardrail that covers the library; create it with /sdlc:add-guardrail)");
  if (stack.packages.some((p) => p.name === opts.add)) throw new Error(`${opts.add} is already tracked`);
  stack.packages.push({ name: opts.add, registry: opts.npm ? "npm" : "pypi", guardrail: opts.guardrail, known: "" });
}

const rows = await checkStack(stack, fetchJson);
if (opts.add || opts.write) {
  stack = recordVersions(stack, rows, today(), opts.write ? null : [opts.add]); // --add records only the new package
  writeFileSync(file, `${JSON.stringify(stack, null, 2)}\n`, "utf8");
}
const report = renderReport(rows, stack);
if (opts.markdown) {
  console.log(report);
  process.exit(0);
}
console.log(report);
const attention = needsAttention(rows);
if (opts.write || opts.add) {
  console.log(green(`stack.json updated (${rows.length} packages, checked ${stack.checked}).`));
  process.exit(0);
}
if (attention.length === 0) {
  console.log(green("The stack is up to date: no new minor or major releases, all licences allowed."));
  process.exit(0);
}
console.log(yellow(`${attention.length} item(s) need a look: ${attention.map((r) => r.name).join(", ")}`));
console.log(red("Next: /sdlc:update-stack  (skill stack-upgrade)"));
process.exit(10);
