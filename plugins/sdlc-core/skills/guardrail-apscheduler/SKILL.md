---
name: guardrail-apscheduler
description: >
  Optional coding guardrail for in-process scheduled jobs with APScheduler (AsyncIOScheduler) in
  FastAPI apps: registration in lifespan, idempotency, multi-replica safety and testing. Load only
  when the project's CLAUDE.md lists guardrail-apscheduler as active.
---

# Guardrail: APScheduler (optioneel)

## MUST
- `AsyncIOScheduler` gestart en gestopt in de FastAPI-lifespan; jobs geregistreerd vanuit één module.
- Jobs idempotent; `max_instances=1` en `coalesce=True` tenzij anders beargumenteerd.
- **Meerdere replica's in Kubernetes**: voorkom dubbele uitvoering met een distributed lock (guardrail-redis) of kies een Kubernetes CronJob (ADR via decision-gate).
- Logging met job-id en duur; fouten worden gelogd en gemeten, niet ingeslikt.

## NEVER
- Zware/lange jobs in hetzelfde proces als de API zonder timeout.
- Tijdzone-naïeve triggers (altijd `timezone=UTC` of expliciete zone).

## Test-regels (TDD)
- Test de jobfunctie los van de scheduler; één wiring-test dat de job geregistreerd is.

## Referenties
`references/patterns.md` — voorbeeld background task.

## Bron
python-backend-expert §Quick Decision Rules (Background job); references/patterns.md §APScheduler Background Task.
