---
name: guardrail-pydantic-ai
description: >
  Optional coding guardrail for Pydantic-AI agents in Python: typed agents and results, tools,
  model settings, provider differences and testing without real model calls. Load only when the
  project's CLAUDE.md lists guardrail-pydantic-ai as active and you build or review LLM agents.
  Always combine with guardrail-llm for input/output safety.
---

# Guardrail: Pydantic-AI (optional)

## MUST
- Every agent has a typed result model (Pydantic) and typed deps; agents live in `app/agents/{domain}_agent.py`.
- Tools have a Pydantic input schema and check authorization themselves (the agent acts on behalf of a user, not as admin).
- Model and provider come from settings (ADR), not hard-coded.
- **Settings-mapping pitfall**: a key being present on the settings type does not prove it reaches the wire for the active provider. Read the active provider's request-construction path; unsupported → the documented passthrough (`extra_body` etc.). Telemetry about "applied" settings is computed from the actual request, not from the config.
- Explicit timeouts, max tokens and retries.

## NEVER
- Use unvalidated model output directly for DB writes, shell, URLs or HTML.
- Concatenate the system prompt and user input without separation (see guardrail-llm).
- Secrets or PII in prompts unless the ADR allows it.

## Security rules
- Prompt injection, excessive agency and data exfiltration follow guardrail-llm (OWASP LLM Top 10).
- Tool calls with side effects require confirmation or an allowlist.

## Test rules (TDD)
- Unit tests with `TestModel`/`FunctionModel` (no real API calls); a contract test on the result model.
- Evals for quality separate from unit tests (fixed dataset, threshold in CI).

## References
`references/patterns.md` — canonical agent example.

## Source
python-backend-expert §Mapping User/Config Params, §Quick Decision Rules (AI call); references/patterns.md §Pydantic-AI Agent.
