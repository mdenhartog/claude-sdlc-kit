---
name: guardrail-celery
description: >
  Optional coding guardrail for Celery background tasks: task design, idempotency, retries and
  retry-exhaustion semantics, broker security and testing. Load only when the project's CLAUDE.md
  lists guardrail-celery as active and you write, review or test Celery tasks.
---

# Guardrail: Celery (optional)

## MUST
- Tasks are **idempotent** (safe to run twice) and only take ids/primitives as arguments, never ORM objects.
- Explicit `max_retries`, `countdown`/backoff with jitter, and `acks_late=True` + `task_reject_on_worker_lost=True` for critical tasks.
- Every task is dispatched somewhere (`.delay()`/`.apply_async()`/schedule); an unused task is dead code.
- Time limits per task (`soft_time_limit`, `time_limit`).

## Retry exhaustion (pitfall)
- Want the **original** exception to escape on exhaustion: pass `exc=` to `self.retry(...)`.
- Want a fallback path on exhaustion (`except MaxRetriesExceededError`): **omit** `exc=`. With `exc=` inside an active `except` block Celery re-raises the original exception instead of `MaxRetriesExceededError` — the happy path hides this.
- Verify empirically with `task.apply(args=..., retries=<max_retries>, throw=True)`.

## NEVER
- The pickle serializer (only `json`).
- Secrets or PII as task arguments (they end up in the broker and logs).
- Long synchronous tasks without progress/timeout.

## Security rules
- The broker (Redis/RabbitMQ) only reachable internally, with auth and TLS; separate credentials per environment.
- The result backend holds no sensitive data or has a short TTL.

## Test rules (TDD)
- Unit-test the task function directly; an integration test with `task_always_eager` only for wiring.
- Test retry behaviour and exhaustion explicitly.

## Automatic check
- Semgrep custom rule: `task_serializer`/`accept_content` must not contain `pickle`; dead-code check for undispatched tasks (security-reviewer §Dead Code).

## Source
python-backend-expert §Celery Retry-Exhaustion Semantics; security-reviewer §Dead Code (orphaned tasks).
