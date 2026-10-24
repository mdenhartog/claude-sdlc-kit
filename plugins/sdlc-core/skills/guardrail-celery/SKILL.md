---
name: guardrail-celery
description: >
  Optional coding guardrail for Celery background tasks: task design, idempotency, retries and
  retry-exhaustion semantics, broker security and testing. Load only when the project's CLAUDE.md
  lists guardrail-celery as active and you write, review or test Celery tasks.
---

# Guardrail: Celery (optioneel)

## MUST
- Taken zijn **idempotent** (veilig om twee keer uit te voeren) en krijgen alleen ids/primitieven als argument, nooit ORM-objecten.
- Expliciete `max_retries`, `countdown`/backoff met jitter, en `acks_late=True` + `task_reject_on_worker_lost=True` voor kritieke taken.
- Elke taak wordt ergens gedispatcht (`.delay()`/`.apply_async()`/schedule); een ongebruikte taak is dode code.
- Tijdslimieten per taak (`soft_time_limit`, `time_limit`).

## Retry-exhaustion (valkuil)
- Wil je dat de **originele** exceptie bij uitputting ontsnapt: geef `exc=` mee aan `self.retry(...)`.
- Wil je bij uitputting een fallback-pad (`except MaxRetriesExceededError`): laat `exc=` **weg**. Met `exc=` binnen een actief `except`-blok re-raiset Celery de originele exceptie i.p.v. `MaxRetriesExceededError` — het happy-path gedrag verbergt dit.
- Verifieer empirisch met `task.apply(args=..., retries=<max_retries>, throw=True)`.

## NEVER
- Pickle-serializer (alleen `json`).
- Secrets of PII als taakargument (komen in broker en logs).
- Lange synchrone taken zonder voortgang/timeout.

## Security-regels
- Broker (Redis/RabbitMQ) alleen intern bereikbaar, met auth en TLS; aparte credentials per omgeving.
- Resultaat-backend bevat geen gevoelige data of heeft een korte TTL.

## Test-regels (TDD)
- Unit-test de taakfunctie direct; integratietest met `task_always_eager` alleen voor wiring.
- Test retry-gedrag en uitputting expliciet.

## Automatische check
- Semgrep custom regel: `task_serializer`/`accept_content` mag geen `pickle` bevatten; dead-code check op ongedispatchte taken (security-reviewer §Dead Code).

## Bron
python-backend-expert §Celery Retry-Exhaustion Semantics; security-reviewer §Dead Code (orphaned tasks).
