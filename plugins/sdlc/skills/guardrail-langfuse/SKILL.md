---
name: guardrail-langfuse
description: >
  Optional observability guardrail for Langfuse + OpenTelemetry (+ Sentry) tracing in Python:
  initialisation, @observe usage, naming, what may and may not be recorded. Load only when the
  project's CLAUDE.md lists guardrail-langfuse as active, typically for apps with LLM features.
---

# Guardrail: Langfuse / OpenTelemetry (optional)

> In Ignite this was "ALWAYS include". In the kit it is **active only when the project chooses it** (decision-gate: observability).

OTLP log and event export from Node.js (collector, SIEM): guardrail-opentelemetry.

## MUST
- Initialise once in `core/tracing.py`, called from the FastAPI lifespan (see `references/tracing.md`).
- `@observe(name="{layer}.{domain}.{operation}")` on service methods and every LLM/agent call; record input/output deliberately and minimally.
- Pass the trace id to logs (correlation) and to a response header for support.
- Flush on shutdown.

## NEVER
- Full request bodies, tokens, passwords or PII in `input`/`metadata`.
- Let tracing errors break through to the user (tracing is best effort).

## Security rules
- Langfuse keys via pydantic-settings `SecretStr`; self-hosted or EU region depending on the data-storage ADR.
- A redaction function for fields with PII before they reach the trace.

## Test rules (TDD)
- Test that redaction works (no PII in a recorded observation).
- Tracing disabled in tests or sent to an in-memory exporter.

## Automatic check
- Semgrep custom rule: `update_current_observation(input=` with `request`/`password`/`token` in the argument.

## References
`references/tracing.md` (init, lifespan, decorator rules, naming, Sentry), `references/traced-service.md` (example service with spans).

## Source
python-backend-expert §Non-Negotiables 5; references/tracing.md; references/patterns.md §Async Service with Langfuse.
