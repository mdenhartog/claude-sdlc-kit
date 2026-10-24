---
name: guardrail-pydantic-ai
description: >
  Optional coding guardrail for Pydantic-AI agents in Python: typed agents and results, tools,
  model settings, provider differences and testing without real model calls. Load only when the
  project's CLAUDE.md lists guardrail-pydantic-ai as active and you build or review LLM agents.
  Always combine with guardrail-llm for input/output safety.
---

# Guardrail: Pydantic-AI (optioneel)

## MUST
- Elke agent heeft een getypeerd resultaatmodel (Pydantic) en getypeerde deps; agents in `app/agents/{domain}_agent.py`.
- Tools hebben een Pydantic input-schema en valideren zelf autorisatie (de agent handelt namens een gebruiker, niet als admin).
- Model en provider komen uit settings (ADR), niet hardcoded.
- **Settings-mapping valkuil**: dat een key in het settings-type staat bewijst niet dat hij op de wire komt voor de actieve provider. Lees het request-constructiepad van de actieve provider; niet ondersteund → documented passthrough (`extra_body` e.d.). Telemetrie over "toegepaste" settings berekenen uit de daadwerkelijke request, niet uit de config.
- Timeouts, max tokens en retries expliciet.

## NEVER
- Ongevalideerde model-output direct gebruiken voor DB-writes, shell, URLs of HTML.
- Systeemprompt en gebruikersinput concateneren zonder scheiding (zie guardrail-llm).
- Secrets of PII in prompts tenzij de ADR dat toestaat.

## Security-regels
- Prompt-injection, excessive agency en data-exfiltratie volgen guardrail-llm (OWASP LLM Top 10).
- Tool-calls met side effects vereisen bevestiging of een allowlist.

## Test-regels (TDD)
- Unit-tests met `TestModel`/`FunctionModel` (geen echte API-calls); contracttest op het resultaatmodel.
- Evals voor kwaliteit apart van unit-tests (vaste dataset, drempel in CI).

## Referenties
`references/patterns.md` — canoniek agent-voorbeeld.

## Bron
python-backend-expert §Mapping User/Config Params, §Quick Decision Rules (AI call); references/patterns.md §Pydantic-AI Agent.
