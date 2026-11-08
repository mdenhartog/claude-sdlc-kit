// Generates docs/sdlc-flow.svg, the flow diagram in the README, with fixed geometry so that the four
// stage blocks are exactly equally wide and the Learn block stands beside them.
// Run after changing the stages: node scripts/build-flow-diagram.mjs
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// Geometry
const MAIN_X = 16, MAIN_W = 680, STAGE_H = 132, GAP = 36, TOP = 16;
const BOX_W = 200, BOX_H = 60, BOX_GAP = 20, BOX_PAD = 20, BOX_Y = 40;
const LEARN_X = 760, LEARN_W = 240;
const stageY = (i) => TOP + i * (STAGE_H + GAP);
const BOTTOM = stageY(3) + STAGE_H;
const WIDTH = LEARN_X + LEARN_W + 16;

// you: you approve before Claude continues; opt: optional phase (dashed)
const stages = [
  { name: "DEFINE", sub: "what and why", note: "you approve each step", steps: [
    { t: "0 Intent", s: "you write it", you: true },
    { t: "1 Spec", s: "acceptance criteria", you: true },
    { t: "2 Threat model + UX", s: "STRIDE, round table", you: true } ] },
  { name: "DESIGN", sub: "how", note: "you approve the design", steps: [
    { t: "3 Design", s: "contracts, design system", you: true },
    { t: "3a Prototype", s: "optional, clickable", you: true, opt: true },
    { t: "4 Units", s: "small and testable" } ] },
  { name: "BUILD", sub: "Claude works on its own", note: "stops only on a failing check", steps: [
    { t: "5 Build", s: "test first, per unit" },
    { t: "6 Challenge", s: "red team vs blue team" },
    { t: "7 Verify", s: "tests, scans, cleanup" } ] },
  { name: "SHIP", sub: "you decide", note: "you merge and approve", steps: [
    { t: "8 Finish", s: "pull request + preview", you: true },
    { t: "9a Staging", s: "ZAP scan + pentest", you: true },
    { t: "9b Production", s: "owner approves", you: true } ] },
];

const out = [];
const add = (s) => out.push(s);
const boxX = (j) => MAIN_X + BOX_PAD + j * (BOX_W + BOX_GAP);

add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${BOTTOM + 52}" width="${WIDTH}" role="img" aria-labelledby="t d" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif">`);
add(`<title id="t">The SDLC flow of the kit</title>`);
add(`<desc id="d">Four equally wide stages from top to bottom: Define (intent, spec, threat model), Design (design, prototype, units), Build (build, challenge, verify) and Ship (finish, staging, production). Beside them the Learn stage with the bug agent feeds back into Define.</desc>`);
add(`<style>
:root{--bg:#ffffff;--stage:#f3f5f8;--stage-line:#cfd6e0;--box:#ffffff;--box-line:#8a96a8;--text:#1b2430;--muted:#5b6778;--you:#d97706;--learn:#e8f5f3;--learn-line:#2a9d8f;--bug:#fff1f0;--bug-line:#d6453d;--arrow:#6b7686}
@media (prefers-color-scheme: dark){:root{--bg:#0f141b;--stage:#1a212b;--stage-line:#2f3946;--box:#222b37;--box-line:#6f7c8f;--text:#e8edf3;--muted:#a3afbf;--you:#f5a524;--learn:#14302d;--learn-line:#3fbfae;--bug:#341b1a;--bug-line:#f0716a;--arrow:#9aa6b6}}
.bg{fill:var(--bg)}.stage{fill:var(--stage);stroke:var(--stage-line)}.box{fill:var(--box);stroke:var(--box-line);stroke-width:1.5}
.you{stroke:var(--you);stroke-width:3}.opt{stroke-dasharray:6 4}
.learn{fill:var(--learn);stroke:var(--learn-line);stroke-width:1.5}.bug{fill:var(--bug);stroke:var(--bug-line);stroke-width:1.5}
.h{font-size:13px;font-weight:700;letter-spacing:.08em;fill:var(--text)}.hs{font-size:12px;fill:var(--muted)}.note{font-size:11px;font-weight:600;fill:var(--you)}.noteplain{font-size:11px;fill:var(--muted)}
.t{font-size:14px;font-weight:700;fill:var(--text)}.s{font-size:11px;fill:var(--muted)}.b{font-size:12px;fill:var(--text)}.lab{font-size:10px;fill:var(--muted)}
.ln{stroke:var(--arrow);stroke-width:1.8;fill:none}.dash{stroke-dasharray:5 4}.ah{fill:var(--arrow)}
</style>`);
add(`<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ah"/></marker></defs>`);
add(`<rect class="bg" width="${WIDTH}" height="${BOTTOM + 52}" rx="10"/>`);

// Stages (equal blocks)
stages.forEach((st, i) => {
  const y = stageY(i);
  add(`<rect class="stage" x="${MAIN_X}" y="${y}" width="${MAIN_W}" height="${STAGE_H}" rx="12"/>`);
  add(`<text class="h" x="${MAIN_X + BOX_PAD}" y="${y + 25}">${st.name}<tspan class="hs" font-weight="400" letter-spacing="0"> · ${esc(st.sub)}</tspan></text>`);
  add(`<text class="${st.note.startsWith("you") ? "note" : "noteplain"}" x="${MAIN_X + MAIN_W - BOX_PAD}" y="${y + 25}" text-anchor="end">${esc(st.note)}</text>`);
  st.steps.forEach((p, j) => {
    const x = boxX(j), by = y + BOX_Y;
    add(`<rect class="box${p.you ? " you" : ""}${p.opt ? " opt" : ""}" x="${x}" y="${by}" width="${BOX_W}" height="${BOX_H}" rx="8"/>`);
    add(`<text class="t" x="${x + BOX_W / 2}" y="${by + 26}" text-anchor="middle">${esc(p.t)}</text>`);
    add(`<text class="s" x="${x + BOX_W / 2}" y="${by + 45}" text-anchor="middle">${esc(p.s)}</text>`);
    if (j < 2) add(`<line class="ln" x1="${x + BOX_W + 2}" y1="${by + BOX_H / 2}" x2="${x + BOX_W + BOX_GAP - 2}" y2="${by + BOX_H / 2}" marker-end="url(#a)"/>`);
  });
  if (i < 3) {
    const cx = MAIN_X + MAIN_W / 2;
    add(`<line class="ln" x1="${cx}" y1="${y + STAGE_H + 2}" x2="${cx}" y2="${y + STAGE_H + GAP - 2}" marker-end="url(#a)"/>`);
  }
});

// Build: finding = failing test, from Challenge back to Build
{
  const y = stageY(2) + BOX_Y + BOX_H, x6 = boxX(1) + BOX_W / 2 - 40, x5 = boxX(0) + BOX_W / 2 + 40;
  add(`<path class="ln dash" d="M${x6} ${y + 2} C${x6} ${y + 26} ${x5} ${y + 26} ${x5} ${y + 4}" marker-end="url(#a)"/>`);
  add(`<text class="lab" x="${(x5 + x6) / 2}" y="${y + 36}" text-anchor="middle">finding = new failing test</text>`);
}

// Learn block beside the stages
const lx = LEARN_X + 16, lw = LEARN_W - 48, ly0 = TOP, lh = BOTTOM - TOP;
add(`<rect class="learn" x="${LEARN_X}" y="${ly0}" width="${LEARN_W}" height="${lh}" rx="12"/>`);
add(`<text class="h" x="${LEARN_X + 16}" y="${ly0 + 25}">LEARN<tspan class="hs" font-weight="400" letter-spacing="0"> · after release</tspan></text>`);
const midShip = stageY(3) + STAGE_H / 2, midDefine = stageY(0) + STAGE_H / 2;
const boxes = {
  intent: { y: midDefine - 30, h: 60 },
  agent: { y: midDefine - 30 + 60 + 30, h: 0 },
};
const A = { y: midShip - 40, h: 80 };      // watch
const B = { y: A.y - 30 - 80, h: 80 };      // triage
const D = boxes.intent;                      // intent
const C = { y: D.y + D.h + 30, h: 0 }; C.h = B.y - 30 - C.y; // bug agent fills the rest
const cx = lx + lw / 2;
const mini = (b, cls, title, lines) => {
  add(`<rect class="${cls}" x="${lx}" y="${b.y}" width="${lw}" height="${b.h}" rx="8"/>`);
  add(`<text class="t" x="${cx}" y="${b.y + 24}" text-anchor="middle">${esc(title)}</text>`);
  lines.forEach((l, k) => add(`<text class="s" x="${cx}" y="${b.y + 43 + k * 15}" text-anchor="middle">${esc(l)}</text>`));
};
mini(A, "box", "10 Watch", ["alerts, errors, evals,", "user feedback"]);
mini(B, "box", "Triage", ["one SIG-nnn per signal:", "bug or feature?"]);
mini(D, "box", "New intent", ["feature: you write it"]);
// bug agent
add(`<rect class="bug" x="${lx}" y="${C.y}" width="${lw}" height="${C.h}" rx="8"/>`);
add(`<text class="t" x="${cx}" y="${C.y + 26}" text-anchor="middle">Bug agent</text>`);
add(`<text class="s" x="${cx}" y="${C.y + 44}" text-anchor="middle">after every release</text>`);
["watches the new release", "registers each bug", "reproduces it as a failing test", "drafts the bug intent", "fixes it: Define → Ship", "you merge, you approve prod"].forEach((l, k) =>
  add(`<text class="b" x="${lx + 14}" y="${C.y + 76 + k * 24}">• ${esc(l)}</text>`));
// arrows inside Learn (upwards)
const up = (from, to) => add(`<line class="ln" x1="${cx}" y1="${from.y - 2}" x2="${cx}" y2="${to.y + to.h + 2}" marker-end="url(#a)"/>`);
up(A, B); up(B, C); up(C, D);
add(`<text class="lab" x="${cx + 8}" y="${B.y - 11}">bug</text>`);
// feature bypass: triage -> new intent along the right edge
const bx = lx + lw + 12;
add(`<path class="ln dash" d="M${lx + lw + 2} ${B.y + B.h / 2} H${bx} V${D.y + D.h / 2} H${lx + lw + 4}" marker-end="url(#a)"/>`);
add(`<text class="lab" transform="translate(${bx + 12} ${(B.y + D.y) / 2 + 20}) rotate(-90)" text-anchor="middle">feature / improvement</text>`);

// Arrows between the main column and Learn
add(`<line class="ln" x1="${MAIN_X + MAIN_W + 2}" y1="${midShip}" x2="${LEARN_X - 2}" y2="${midShip}" marker-end="url(#a)"/>`);
add(`<text class="lab" x="${(MAIN_X + MAIN_W + LEARN_X) / 2}" y="${midShip - 8}" text-anchor="middle">released</text>`);
add(`<line class="ln" x1="${LEARN_X + 2}" y1="${midDefine}" x2="${MAIN_X + MAIN_W + 2}" y2="${midDefine}" marker-end="url(#a)"/>`);
add(`<text class="lab" x="${(MAIN_X + MAIN_W + LEARN_X) / 2}" y="${midDefine - 8}" text-anchor="middle">new intent</text>`);

// Legend
const ly = BOTTOM + 36;
add(`<rect class="box you" x="${MAIN_X}" y="${ly - 12}" width="28" height="16" rx="4"/><text class="s" x="${MAIN_X + 38}" y="${ly + 1}">you approve before Claude continues</text>`);
add(`<rect class="box" x="${MAIN_X + 270}" y="${ly - 12}" width="28" height="16" rx="4"/><text class="s" x="${MAIN_X + 308}" y="${ly + 1}">Claude works on its own</text>`);
add(`<rect class="box you opt" x="${MAIN_X + 470}" y="${ly - 12}" width="28" height="16" rx="4"/><text class="s" x="${MAIN_X + 508}" y="${ly + 1}">optional</text>`);
add(`<rect class="bug" x="${MAIN_X + 590}" y="${ly - 12}" width="28" height="16" rx="4"/><text class="s" x="${MAIN_X + 628}" y="${ly + 1}">bug agent</text>`);
add(`</svg>`);

writeFileSync(path.join(ROOT, "docs", "sdlc-flow.svg"), out.join("\n") + "\n");
console.log("docs/sdlc-flow.svg written");
