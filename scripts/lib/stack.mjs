// Pure helpers behind scripts/check-stack.mjs: version comparison, licence normalisation and the report.

const numbers = (version) => String(version).split(/[.+-]/).map((part) => Number.parseInt(part, 10)).filter(Number.isInteger);

/** How far `latest` is ahead of `known`: "same", "patch", "minor", "major" (a 0.x minor counts as major), or "unknown". */
export function bumpKind(known, latest) {
  if (!known) return "unknown";
  const [a = 0, b = 0, c = 0] = numbers(known);
  const [x = 0, y = 0, z = 0] = numbers(latest);
  if (x !== a) return x > a ? "major" : "same";
  if (y !== b) return y > b ? (a === 0 ? "major" : "minor") : "same";
  return z > c ? "patch" : "same";
}

/** Normalises a short licence name (a classifier or one SPDX id) to an SPDX-like id; an expression is left exactly as written. */
export function normaliseLicense(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return "unknown";
  if (/\s(?:AND|OR|WITH)\s/.test(text)) return text; // an SPDX expression: never collapse it to its first licence
  const map = [
    [/^mit\b/i, "MIT"], [/^apache/i, "Apache-2.0"],
    [/^bsd[- ]?3|^3-clause|^new bsd/i, "BSD-3-Clause"], [/^bsd[- ]?2|^2-clause/i, "BSD-2-Clause"], [/^bsd\b/i, "BSD-3-Clause"],
    [/^isc\b/i, "ISC"], [/^mpl[- ]?2/i, "MPL-2.0"], [/^psf|^python software foundation/i, "PSF-2.0"], [/^unlicense/i, "Unlicense"],
  ];
  const hit = map.find(([pattern]) => pattern.test(text));
  return hit ? hit[1] : text.length > 40 ? "unknown" : text;
}

/** Evaluates an SPDX expression: AND needs every operand allowed, OR needs one, AND binds tighter than OR. Unknown text is not allowed. */
export function licenseAllowed(license, allowed) {
  const tokens = String(license).replace(/[()]/g, " $& ").split(/\s+/).filter(Boolean);
  let i = 0;
  const operator = (word) => tokens[i]?.toUpperCase() === word;
  const atom = () => {
    if (tokens[i] === "(") {
      i += 1;
      const inner = either();
      if (tokens[i] === ")") i += 1;
      return inner;
    }
    const id = tokens[i++];
    return id !== undefined && allowed.includes(id);
  };
  const both = () => { let ok = atom(); while (operator("AND")) { i += 1; const next = atom(); ok = ok && next; } return ok; };
  function either() { let ok = both(); while (operator("OR")) { i += 1; const next = both(); ok = ok || next; } return ok; }
  const result = either();
  return i === tokens.length && result;
}

async function fromPypi(name, fetchJson) {
  const { info } = await fetchJson(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`);
  const classifier = (info.classifiers ?? []).find((c) => c.startsWith("License ::") && !c.endsWith("OSI Approved"));
  return { latest: info.version, license: normaliseLicense(info.license_expression || classifier?.split(" :: ").pop() || info.license) };
}

async function fromNpm(name, fetchJson) {
  const data = await fetchJson(`https://registry.npmjs.org/${name}/latest`);
  return { latest: data.version, license: normaliseLicense(typeof data.license === "string" ? data.license : data.license?.type) };
}

/** Looks every package up; a failed lookup is reported per package and never aborts the run. */
export async function checkStack(stack, fetchJson) {
  return Promise.all(stack.packages.map(async (pkg) => {
    try {
      const found = await (pkg.registry === "npm" ? fromNpm(pkg.name, fetchJson) : fromPypi(pkg.name, fetchJson));
      const bump = bumpKind(pkg.known, found.latest);
      const licenseOk = licenseAllowed(found.license, stack.allowedLicenses);
      return { ...pkg, ...found, bump, licenseOk, constrained: Boolean(pkg.constraint) };
    } catch (error) {
      return { ...pkg, latest: "", license: "unknown", bump: "error", licenseOk: false, error: String(error.message ?? error) };
    }
  }));
}

/** The rows that need a person: any major or minor release, a licence outside the allowed list, or a failed lookup. */
export const needsAttention = (rows) => rows.filter((r) => ["major", "minor", "error"].includes(r.bump) || !r.licenseOk);

export function renderReport(rows, stack) {
  const lines = ["| Package | Known | Latest | Change | Licence | Guardrail |", "|---|---|---|---|---|---|"];
  for (const r of rows) {
    const flag = !r.licenseOk && r.bump !== "error" ? " ⚠ not on the allowed list" : "";
    lines.push(`| ${r.name} (${r.registry}) | ${r.known || "—"} | ${r.latest || "?"} | ${r.bump}${r.constrained ? " (capped)" : ""} | ${r.license}${flag} | ${r.guardrail} |`);
  }
  const watch = stack.watch.map((w) => `- [${w.name}](${w.url}) — ${w.why} (${w.guardrail})`);
  return `${lines.join("\n")}\n\nPlaces to read for changes that no package shows:\n${watch.join("\n")}\n`;
}

/** Records the checked versions (never touches constraints or notes). With `only`, just those packages are recorded, so a pending upgrade of another package stays visible. */
export function recordVersions(stack, rows, today, only = null) {
  const latest = new Map(rows.filter((r) => r.latest && (!only || only.includes(r.name))).map((r) => [r.name, r.latest]));
  return { ...stack, checked: only ? stack.checked : today, packages: stack.packages.map((p) => ({ ...p, known: latest.get(p.name) ?? p.known })) };
}
