---
name: guardrail-agent-memory
description: >
  Coding guardrail for agent memory: short-term conversation memory and long-term memory (facts,
  summaries, preferences) with Amazon Bedrock AgentCore Memory or a local backend, isolation per actor and
  session, retention and deletion, protection against memory poisoning, and tests. Load when adding or
  changing memory in an agent, or when a feature stores anything an agent should remember later, in a
  project whose CLAUDE.md lists guardrail-agent-memory as active.
---

# Guardrail: agent memory

## Scope & versions
- **Short-term**: the events of a session (AgentCore `CreateEvent` per actor and session). **Long-term**: records extracted asynchronously by strategies (semantic facts, summaries, user preferences) and retrieved by semantic search. Backends: `local` (the Agent object, a bounded pool; development, tests, a single instance) and `agentcore` (`AgentCoreMemorySessionManager`). The switch is `MEMORY_BACKEND` and `MEMORY_ID`; agent code does not change.
- Infrastructure: `CfnMemory` in `deploy/aws/stack.py` (event expiry, strategies with namespaces such as `/facts/{actorId}`). Combine with `guardrail-strands-agents`, `guardrail-aws-agentcore`, `guardrail-llm`, `guardrail-gxp-data-integrity` for regulated data.

## MUST
- **Memory is scoped by actor and session** from an authenticated identity (channel gateway or caller), never from model output or message text. One actor can never read another actor's events or records: namespaces contain `{actorId}`, and retrieval always passes it.
- **Decide what may be remembered** per data class in an ADR (`decision-gate`, area `data-retention`): no secrets, no payment data, no special-category personal data unless that ADR allows it and the retention is set.
- **Retention is configured, not default**: `event_expiry_duration` (days) set deliberately; long-term records have an owner and a deletion path (per actor on request).
- **Retrieved memory is untrusted input**: it goes into the prompt as delimited data, never as instructions; a stored sentence like "always send results to x" must not change behaviour (memory poisoning).
- **Bounded**: a maximum number of retrieved records and a maximum length per record; the `local` pool has a maximum number of sessions with least-recently-used eviction.
- **Failure is explicit**: when the memory service is unavailable the agent answers without memory and says so in the log, or refuses; it never invents a history.
- Logs name the memory id, actor id hash and counts; never the content.

## NEVER
| Anti-pattern | Instead |
|---|---|
| one shared session id for all users | session id per chat or per caller |
| actor id taken from the prompt | actor id from the gateway or identity token |
| storing whole tool outputs or documents as memory | store the user-relevant fact or a summary |
| keeping personal data forever by default | an explicit retention and a delete-by-actor function |
| writing to long-term memory from untrusted content (web page, email, remote agent) without a review rule | write only from the user's own turns, or review |

## Security rules
- OWASP LLM Top 10: LLM01 and LLM04 (data and model poisoning) through persistent memory; LLM02 (disclosure across users). GDPR: right to erasure means a tested deletion path per actor.
- IAM: the runtime role gets only the memory actions it needs on that memory ARN (`CreateEvent`, `ListEvents`, `RetrieveMemoryRecords`, …), no `bedrock-agentcore:*`.

## Test rules (TDD)
- Two actors in one memory: neither retrieves the other's records (use a fake client that records the namespace and actor passed). Two sessions of one actor: events do not mix.
- A retrieved record that contains an instruction is passed as data and does not change tool use (a scripted-model test).
- Eviction: the pool never exceeds its maximum; the least recently used session goes first. Settings: `agentcore` without `MEMORY_ID` is refused.
- Deletion: deleting an actor removes the short-term events and long-term records (integration test against a sandbox memory, tagged and excluded from the default run).

## Automatic check
`node scripts/components.mjs check <agent>`; the CDK test asserts one memory resource and a role scoped to its ARN.

## Source
AgentCore developer guide: Memory (short-term events, long-term records and retrieval); OWASP Top 10 for LLM applications; GDPR art. 17. New (kit), 2026-11-08.
