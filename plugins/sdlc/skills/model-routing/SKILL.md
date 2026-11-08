---
name: model-routing
description: >
  Chooses the cheapest model that gives the best result for each task and escalates automatically
  when a task turns out harder: Haiku for bounded read-only or mechanical work, Sonnet for
  implementation and reviews, Opus for architecture, security, moderation and hard debugging, and
  optionally a local Ollama model for light offline work. Covers how subagents are spawned with a
  model, escalation and de-escalation rules, never-downgrade rules for gates, local-model sessions
  and the optional LLM gateway. Use whenever work is delegated to a subagent, when a task is
  started, when the user wants to save tokens, or when a cheaper model fails.
---

# Model routing

## Tiers
| Tier | Model | Use for | Never for |
|---|---|---|---|
| **light** | `haiku` (or the local model, see below) | finding files and symbols, summarising logs/diffs/docs, formatting, renaming, generating test data and fixtures, filling templates, release notes from commits, translations of UI copy drafts | security review, architecture, final review, GxP evidence decisions |
| **standard** | `sonnet` | implementing units test-first, frontend/backend/mobile work, code review, QA strategy, UX critique, platform work | — |
| **heavy** | `opus` | architecture and contracts, threat models and security architecture, red team, moderator decisions, validation lead, debugging that failed twice, cross-cutting refactors | trivial edits (waste) |

The kit's agents carry their tier in their frontmatter (`model:`): `scout` = haiku; builders, `bug-agent`, code-reviewer, qa-strategist, ux-critic, ui-designer, tech-writer = sonnet; product-owner, architect, security-architect, red-team, moderator, validation-lead = opus. When spawning a subagent for ad-hoc work, pass the `model` parameter from this table; an agent without a `model` runs on the session's model, which is usually more expensive than needed.

## Automatic escalation
1. Start at the lowest tier allowed for the task class.
2. Escalate one tier when: the result fails its gate (tests red, review rejects, validator errors) **twice**; the agent reports low confidence or missing context; the task touches security, identity, GxP data integrity or a public contract after all; the diff grows beyond ~5 files.
3. Escalation carries the full context of the failed attempt (what was tried, error output) — never a silent retry on the same tier.
4. De-escalate only for follow-up mechanical work (e.g. after Opus designed it, Haiku renames across files).
5. **Never downgrade gates**: threat model, red-vs-blue, security review, moderator decisions and GxP validation review always run on their own tier, even when budget is tight.
6. Record the tier used per unit in the plan's progress notes, so `/usage` patterns can be tuned.

## Local model (Ollama) — optional, chosen in `project-setup`
- **Local session** for light tasks only (docs, templates, test data, formatting, small refactors guarded by tests): `scripts/claude-local.mjs` (kit) starts Claude Code against Ollama's Anthropic-compatible API (`ANTHROPIC_BASE_URL=http://localhost:11434`) with the chosen model. Requires Ollama ≥ 0.14 and a context window of ≥ 32K tokens (`OLLAMA_CONTEXT_LENGTH=32768` when starting Ollama).
- Limits: weaker reasoning, complex tool use and subagents can be unreliable, no vision guarantee. Measured on 2026-10-24 with `qwen3:8b` (Ollama 0.40.10, consumer hardware): the connection works end to end, but one trivial prompt took over 10 minutes because of Claude Code's large system prompt, and the model called a tool instead of answering. Use a coding model of ≥ 30B parameters on a GPU for real work; small models only for single-shot text tasks. Hooks and guardrails still apply; the same gates run on the normal tiers before merge.
- Privacy: code and data stay on the machine — useful for confidential code, but evidence for GxP and security reviews is still produced on the standard/heavy tiers.
- **Hybrid in one session (advanced)**: an LLM gateway (LiteLLM proxy, MIT outside `enterprise/`) as `ANTHROPIC_BASE_URL` that routes the haiku model name to the local model and all other names to Anthropic. Keys stay in the gateway's environment; enterprise features are not used. Only with an ADR (area `model-routing`).

## Rules
- Prefer fewer, better-scoped subagent calls over many cheap ones that need rework.
- Content returned by a local or cheaper model is reviewed like any other change; it never skips a gate.
- Never send secrets or production data to any model; local models included.
