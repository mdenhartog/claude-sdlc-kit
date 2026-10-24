---
name: guardrail-apscheduler
description: >
  Optional coding guardrail for in-process scheduled jobs with APScheduler (AsyncIOScheduler) in
  FastAPI apps: registration in lifespan, idempotency, multi-replica safety and testing. Load only
  when the project's CLAUDE.md lists guardrail-apscheduler as active.
---

# Guardrail: APScheduler (optional)

## MUST
- `AsyncIOScheduler` started and stopped in the FastAPI lifespan; jobs registered from one module.
- Jobs idempotent; `max_instances=1` and `coalesce=True` unless argued otherwise.
- **Several replicas in Kubernetes**: prevent double execution with a distributed lock (guardrail-redis) or choose a Kubernetes CronJob (ADR via the decision-gate).
- Logging with job id and duration; errors are logged and measured, not swallowed.

## NEVER
- Heavy/long jobs in the same process as the API without a timeout.
- Timezone-naive triggers (always `timezone=UTC` or an explicit zone).

## Test rules (TDD)
- Test the job function separately from the scheduler; one wiring test that the job is registered.

## References
`references/patterns.md` — example background task.

## Source
python-backend-expert §Quick Decision Rules (Background job); references/patterns.md §APScheduler Background Task.
