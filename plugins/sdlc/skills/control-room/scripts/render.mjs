// Control Room texts (skill control-room): the bodies of gate pull requests, decision issues, the
// status issue and the confirmation comments. Every text a run produced is escaped, so it cannot add
// markup, links or @mentions; only the kit's own wording and validated logins are rendered as-is.

export const PHASES = [
  ["0", "Intent"], ["1", "Spec"], ["2", "Threat model"], ["3", "Design"], ["3a", "Prototype"], ["4", "Plan"],
  ["5", "Build"], ["6", "Challenge"], ["7", "Verify"], ["8", "Pull request"], ["9", "Release"], ["10", "Learn"],
];
const phaseName = (num) => (PHASES.find(([n]) => n === String(num)) ?? [num, "Phase"])[1];

/** What each choice causes, per gate kind (from sdlc-flow at autonomy level 2). */
const NEXT = {
  spec: { approve: "Threat model and UX review (phase 2) start at the next run.", changes: "Claude revises the spec with your review and asks you again." },
  threat: { approve: "Design (phase 3) starts at the next run.", changes: "Claude reworks the threat model with your review and asks you again." },
  design: { approve: "Claude plans the units and builds, challenges and verifies them on its own (phases 4–7). You are asked again at the pull request.", changes: "Claude reworks the design with your review and asks you again." },
  prototype: { approve: "The prototype is handed off; Claude plans and builds on its own (phases 4–7).", changes: "Claude revises the prototype with your review and asks you again." },
  plan: { approve: "Claude builds, challenges and verifies the units on its own (phases 5–7).", changes: "Claude revises the plan with your review and asks you again." },
  pr: { approve: "After your merge Claude prepares the staging release (phase 9).", changes: "Claude fixes the review points on the branch and asks you again." },
  staging: { approve: "Claude opens the GitOps pull request for staging; ZAP and the pentest run there.", changes: "Nothing is deployed; Claude addresses your review first." },
  production: { approve: "Claude opens the GitOps pull request for production. You merge that one to deploy.", changes: "Nothing is deployed; Claude addresses your review first." },
  gxp: { approve: "The QA review is recorded here. The formal signature stays in the QMS.", changes: "Claude addresses the findings and asks QA again." },
  other: { approve: "The flow continues with the next phase.", changes: "Claude reworks this step with your review and asks again." },
};
const nextFor = (kind) => NEXT[kind] ?? NEXT.other;

/** Escapes run-produced text for GitHub Markdown: no HTML, no mentions, no links, single line. */
export function esc(text) {
  return String(text ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/[\\`*_{}[\]()#+!|~]/g, (c) => `\\${c}`)
    .replace(/@/g, "@\u200b")
    .replace(/(https?):\/\//gi, "$1\u200b://")
    .trim();
}

export const gateMarker = (id) => `<!-- sdlc-gate:${id} -->`;
export const questionMarker = (id) => `<!-- sdlc-question:${id} -->`;

/** The feature's place in the flow: ✓ done, ● here, ○ to come. */
export function phaseTrail(current) {
  const at = PHASES.findIndex(([n]) => n === String(current));
  return PHASES.map(([n, name], i) => (i < at ? `✓ ${n} ${name}` : i === at ? `**● ${n} ${name}**` : `○ ${n} ${name}`)).join(" · ");
}

function deciders(kind, roles) {
  const at = (logins) => logins.map((l) => `@${l}`).join(" or ");
  if (kind === "production") return `Only @${roles.owner} decides (production).`;
  if (kind === "gxp") return roles.qa.length ? `@${roles.owner} or QA (${at(roles.qa)}) decide.` : `@${roles.owner} decides (no QA listed in .sdlc/roles.json).`;
  return `${at([roles.owner, ...roles.approvers])} decide.`;
}

function linkLine(name, target, repo) {
  if (/^https:\/\//.test(target)) return `- [${esc(name)}](${target})`;
  if (repo?.repoUrl) return `- [${esc(name)}](${repo.repoUrl}/blob/${repo.branch ?? "main"}/${target.split("/").map(encodeURIComponent).join("/")})`;
  return `- ${esc(name)}: \`${target.replace(/`/g, "")}\``;
}

export function gateBody(gate, feature, roles, repo = null) {
  const next = nextFor(gate.kind);
  const how = gate.kind === "pr"
    ? `**Merge** this pull request yourself (squash) when you agree, or use **Review changes → Request changes** and say what should change.`
    : `Use **Review changes** at the top of the *Files changed* tab: **Approve**, or **Request changes** and say what should change. Your review counts for the latest commit only.`;
  const lines = [
    gateMarker(gate.id),
    `**${esc(feature?.name ?? gate.feature ?? "Feature")}** · phase ${gate.phase} ${phaseName(gate.phase)}`,
    "",
    "## What you decide",
    esc(gate.title),
    "",
    esc(gate.summary),
    "",
    "## What is in it",
    ...(gate.highlights?.length ? gate.highlights.map((h) => `- ${esc(h)}`) : ["- See *Files changed*."]),
    "",
    "## What Claude checked",
    ...(gate.checks?.length ? gate.checks.map((c) => `- ✅ ${esc(c)}`) : ["- Nothing reported for this gate."]),
    "",
    "## What happens next",
    gate.kind === "pr" ? `- **Merge** → ${next.approve}` : `- **Approve** → ${next.approve}`,
    `- **Request changes** → ${next.changes}`,
    "",
    "## How to decide",
    how,
    deciders(gate.kind, roles),
    "",
  ];
  if (Object.keys(gate.links ?? {}).length) lines.push("## Related", ...Object.entries(gate.links).map(([n, t]) => linkLine(n, t, repo)), "");
  lines.push("## Where this feature is", phaseTrail(gate.phase), "", "<sub>Opened by the SDLC runner (skill control-room). Text from runs is shown escaped.</sub>");
  return lines.join("\n");
}

export function questionBody(question, feature, roles) {
  const options = [...question.options].sort((a, b) => (a.id === question.recommend ? -1 : b.id === question.recommend ? 1 : 0));
  return [
    questionMarker(question.id),
    `**${esc(feature?.name ?? question.feature ?? "Feature")}** · phase ${question.phase ?? "?"} ${phaseName(question.phase)} is paused until this is decided.`,
    "",
    "## The question",
    esc(question.prompt),
    "",
    question.context ? esc(question.context) : "",
    "",
    "## Options",
    ...options.map((o) => `- \`${o.id}\` — ${esc(o.text)}${o.id === question.recommend ? " **(recommended)**" : ""}${o.consequences ? `\n  ${esc(o.consequences)}` : ""}`),
    "",
    "## How to answer",
    `Reply with a comment that contains only \`/choose ${question.recommend ?? options[0].id}\` (or another option id). The latest valid choice counts; the answer is recorded as an ADR.`,
    `${[roles.owner, ...roles.approvers].map((l) => `@${l}`).join(" or ")} may answer.`,
    "",
    "## Where this feature is",
    phaseTrail(question.phase),
  ].join("\n");
}

export function statusBody(features) {
  return [
    "<!-- sdlc-status -->",
    "Updated by the SDLC runner after every run. Each row links to what the feature waits for.",
    "",
    "| Feature | Phase | Status | Link |",
    "|---|---|---|---|",
    ...features.map((f) => `| ${esc(f.name)} | ${f.phase} ${phaseName(f.phase)} | ${esc(f.status)} | ${f.url ? `[open](${f.url})` : "—"} |`),
  ].join("\n");
}

export function recordedComment(gate, decision, sha) {
  const next = nextFor(gate.kind);
  const who = `@${decision.by}`;
  const head = decision.status === "approved" ? `${gate.kind === "pr" ? "Merged" : "Approved"} by ${who}` : `Changes requested by ${who}`;
  return [
    `**Recorded by the SDLC runner:** ${head} on commit \`${String(sha).slice(0, 7)}\`${decision.at ? ` (${decision.at})` : ""}.`,
    `Next: ${decision.status === "approved" ? next.approve : next.changes}`,
  ].join("\n");
}
