---
name: guardrail-langfuse
description: >
  Optional observability guardrail for Langfuse + OpenTelemetry (+ Sentry) tracing in Python:
  initialisation, @observe usage, naming, what may and may not be recorded. Load only when the
  project's CLAUDE.md lists guardrail-langfuse as active, typically for apps with LLM features.
---

# Guardrail: Langfuse / OpenTelemetry (optioneel)

> In Ignite was dit "ALWAYS include". In de kit is het **alleen actief als het project het kiest** (decision-gate: observability).

## MUST
- Initialisatie één keer in `core/tracing.py`, aangeroepen vanuit de FastAPI-lifespan (zie `references/tracing.md`).
- `@observe(name="{laag}.{domein}.{operatie}")` op servicemethodes en elke LLM/agent-call; input/output bewust en minimaal vastleggen.
- Trace-id doorgeven aan logs (correlatie) en aan de response-header voor support.
- Flush bij shutdown.

## NEVER
- Volledige request-bodies, tokens, wachtwoorden of PII in `input`/`metadata`.
- Tracing-fouten laten doorbreken naar de gebruiker (tracing is best-effort).

## Security-regels
- Langfuse-keys via pydantic-settings `SecretStr`; self-hosted of EU-regio afhankelijk van ADR over dataopslag.
- Redactie-functie voor velden met PII voordat ze naar de trace gaan.

## Test-regels (TDD)
- Test dat de redactie werkt (geen PII in vastgelegde observation).
- Tracing in tests uitgeschakeld of naar een in-memory exporter.

## Automatische check
- Semgrep custom regel: `update_current_observation(input=` met `request`/`password`/`token` in het argument.

## Referenties
`references/tracing.md` (init, lifespan, decorator-regels, naming, Sentry), `references/traced-service.md` (voorbeeld-service met spans).

## Bron
python-backend-expert §Non-Negotiables 5; references/tracing.md; references/patterns.md §Async Service with Langfuse.
