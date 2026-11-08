import assert from "node:assert/strict";
import test from "node:test";
import { bumpKind, checkStack, licenseAllowed, needsAttention, normaliseLicense, recordVersions, renderReport } from "../lib/stack.mjs";

const stack = {
  allowedLicenses: ["MIT", "Apache-2.0", "BSD-3-Clause"],
  watch: [{ name: "Docs", url: "https://example.com", why: "changes", guardrail: "guardrail-x" }],
  packages: [
    { name: "alpha", registry: "pypi", guardrail: "guardrail-a", known: "1.2.3" },
    { name: "beta", registry: "pypi", guardrail: "guardrail-b", known: "0.4.0", constraint: "pinned by gamma" },
    { name: "gamma", registry: "npm", guardrail: "guardrail-c", known: "9.0.0" },
    { name: "delta", registry: "pypi", guardrail: "guardrail-d", known: "1.0.0" },
  ],
};

test("bumpKind separates patch, minor and major, and treats a 0.x minor as major", () => {
  assert.equal(bumpKind("1.2.3", "1.2.3"), "same");
  assert.equal(bumpKind("1.2.3", "1.2.9"), "patch");
  assert.equal(bumpKind("1.2.3", "1.5.0"), "minor");
  assert.equal(bumpKind("1.2.3", "2.0.0"), "major");
  assert.equal(bumpKind("0.4.0", "0.5.0"), "major");
  assert.equal(bumpKind("0.4.0", "0.4.7"), "patch");
  assert.equal(bumpKind("2.0.0", "1.9.0"), "same");
  assert.equal(bumpKind("", "1.0.0"), "unknown");
  assert.equal(bumpKind("1.0", "1.0.1rc1"), "patch");
});

test("licences are normalised and checked against the allowed list", () => {
  assert.equal(normaliseLicense("MIT License"), "MIT");
  assert.equal(normaliseLicense("Apache Software License"), "Apache-2.0");
  assert.equal(normaliseLicense("Apache-2.0"), "Apache-2.0");
  assert.equal(normaliseLicense("BSD 3-Clause"), "BSD-3-Clause");
  assert.equal(normaliseLicense(""), "unknown");
  assert.equal(normaliseLicense("GNU Lesser General Public License v3 (LGPLv3) and a very long explanation of terms"), "unknown");
  assert.ok(licenseAllowed("MIT OR GPL-3.0", ["MIT"]));
  assert.ok(!licenseAllowed("MIT AND GPL-3.0-only", ["MIT"]), "AND needs every operand");
  assert.ok(licenseAllowed("MIT AND Apache-2.0", ["MIT", "Apache-2.0"]));
  assert.ok(licenseAllowed("(MIT OR GPL-3.0) AND Apache-2.0", ["MIT", "Apache-2.0"]));
  assert.ok(!licenseAllowed("(GPL-3.0 OR AGPL-3.0) AND MIT", ["MIT"]));
  assert.ok(licenseAllowed("GPL-3.0 AND AGPL-3.0 OR MIT", ["MIT"]), "AND binds tighter than OR");
  assert.ok(!licenseAllowed("", ["MIT"]));
  assert.equal(normaliseLicense("Apache-2.0 AND GPL-3.0-only"), "Apache-2.0 AND GPL-3.0-only");
  assert.equal(normaliseLicense("(MIT OR Apache-2.0)"), "(MIT OR Apache-2.0)");
  assert.ok(!licenseAllowed("GPL-3.0-only", ["MIT"]));
  assert.ok(!licenseAllowed("unknown", ["MIT"]));
});

const fake = (table) => async (url) => {
  const key = Object.keys(table).find((k) => url.includes(k));
  if (!key) throw new Error("answered 404");
  return table[key];
};

test("checkStack reports bumps, licences and failed lookups without aborting", async () => {
  const rows = await checkStack(stack, fake({
    "pypi.org/pypi/alpha": { info: { version: "2.0.0", license_expression: "MIT", classifiers: [] } },
    "pypi.org/pypi/beta": { info: { version: "0.4.1", license: "", classifiers: ["License :: OSI Approved :: GNU General Public License v3 (GPLv3)"] } },
    "registry.npmjs.org/gamma": { version: "9.0.0", license: "Apache-2.0" },
  }));
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(by.alpha.bump, "major");
  assert.equal(by.beta.bump, "patch");
  assert.equal(by.beta.licenseOk, false);
  assert.equal(by.beta.constrained, true);
  assert.equal(by.gamma.bump, "same");
  assert.equal(by.delta.bump, "error");
  assert.deepEqual(needsAttention(rows).map((r) => r.name).sort(), ["alpha", "beta", "delta"]);
});

test("the report names every package and the places to watch; recording keeps notes and constraints", async () => {
  const rows = await checkStack(stack, fake({
    "pypi.org/pypi/alpha": { info: { version: "1.2.4", license_expression: "MIT" } },
    "pypi.org/pypi/beta": { info: { version: "0.4.0", license_expression: "Apache-2.0" } },
    "registry.npmjs.org/gamma": { version: "9.1.0", license: "MIT" },
    "pypi.org/pypi/delta": { info: { version: "1.0.0", license_expression: "BSD-3-Clause" } },
  }));
  const report = renderReport(rows, stack);
  for (const name of ["alpha", "beta", "gamma", "delta", "Docs"]) assert.match(report, new RegExp(name));
  assert.match(report, /\(capped\)/);
  const next = recordVersions(stack, rows, "2026-11-08");
  assert.equal(next.checked, "2026-11-08");
  assert.equal(next.packages.find((p) => p.name === "gamma").known, "9.1.0");
  assert.equal(next.packages.find((p) => p.name === "beta").constraint, "pinned by gamma");
  assert.equal(needsAttention(rows).map((r) => r.name).join(), "gamma");
});

test("adding one package records only that package and keeps pending upgrades visible", async () => {
  const rows = await checkStack(stack, fake({
    "pypi.org/pypi/alpha": { info: { version: "2.0.0", license_expression: "MIT" } },
    "pypi.org/pypi/beta": { info: { version: "0.4.0", license_expression: "MIT" } },
    "registry.npmjs.org/gamma": { version: "9.0.0", license: "MIT" },
    "pypi.org/pypi/delta": { info: { version: "1.0.0", license_expression: "MIT" } },
  }));
  const next = recordVersions({ ...stack, checked: "2026-01-01" }, rows, "2026-11-08", ["alpha"]);
  assert.equal(next.packages.find((p) => p.name === "alpha").known, "2.0.0");
  assert.equal(next.packages.find((p) => p.name === "gamma").known, "9.0.0");
  assert.equal(next.checked, "2026-01-01", "the checked date does not move on --add");
  const unchanged = recordVersions({ ...stack, checked: "x" }, [{ name: "alpha", latest: "5.0.0" }], "d", ["gamma"]);
  assert.equal(unchanged.packages.find((p) => p.name === "alpha").known, "1.2.3");
});
