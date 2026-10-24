---
name: adversarial-review
description: >
  Protocol for challenging work from several sides and converging on one better decision: the
  round table (independent parallel reviews by product-owner, architect, security-architect,
  ux-critic and qa-strategist, synthesised by a moderator) for specs, designs, contracts and
  guardrails, and red-vs-blue rounds (red-team, code-reviewer, security-reviewer against the
  developer) for code and security. Use at the gates of SDLC phases 2, 3 and 6, for new guardrails
  and API contracts, and when the user wants something challenged.
---

# Adversarial review

## A. Round table (phases 2 and 3, contracts, new guardrails)
1. **Assemble the package**: the artefact (spec/design/contract/guardrail) + only the relevant memory items. Do not include earlier reviews.
2. **Parallel and independent**: start the reviewers at the same time as subagents; they do not see each other's output.
   - `product-owner` — value, scope, missing criteria
   - `architect` — boundaries, contracts, coupling, scalability, ADR conflicts
   - `security-architect` — STRIDE, ASVS/MASVS, privacy
   - `ux-critic` — the real user, flows, a11y, "will anyone actually use this?"
   - `qa-strategist` — testability, edge cases, test pyramid
   - optional, when gstack is installed: `/plan-ceo-review` (specs: scope and ambition) and `/plan-design-review` (designs: the designer's eye); `validation-lead` for GxP-relevant artefacts
3. Every reviewer delivers **at most 7 findings**, each with severity (blocker/major/minor), reasoning and a concrete proposal.
4. The **moderator** synthesises:
   - consensus (several reviewers raise the same point)
   - conflicts (reviewers contradict each other) → trade-off + recommendation
   - open questions → `decision-gate` to the user
   - result: updated artefact + ADR(s) for the decisions
5. **The user approves**; only then the next phase.

## B. Red vs blue (phase 6, security-sensitive changes)
1. **Blue** (dev agent) delivers the unit/feature with green tests.
2. **Red** attacks in parallel:
   - `red-team` — abuse cases, attack paths, edge cases, race conditions, business logic.
   - `security-reviewer` — static analysis, CVEs, dead code (SEC/CVE/DEAD report).
   - `code-reviewer` — correctness, single responsibility, rebuild rule, guardrails.
   - gstack `/cso` (when installed) — an independent security audit; its supported findings are treated like red-team findings.
3. Every valid finding first becomes a **failing test** that reproduces the problem; blue fixes it test-first.
4. At most **3 rounds**. Then the moderator decides: fix, accept (ADR, user approval) or back to design.
5. Gate: no open Critical/High.

## Rules
- Reviewers are read-only; only blue changes code.
- Findings without reasoning or without a concrete proposal do not count.
- The moderator decides on arguments and the threat model, never on authority.
