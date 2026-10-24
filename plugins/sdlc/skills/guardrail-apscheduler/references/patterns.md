# guardrail-apscheduler — patterns

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## APScheduler Background Task

```python
# app/core/scheduler.py
"""Background task scheduler."""
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from langfuse.decorators import observe

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler()


@observe(name="scheduler.daily_cleanup")
async def daily_cleanup_job() -> None:
    """Run daily cleanup of expired records."""
    logger.info("scheduler.daily_cleanup.start")
    # ... task logic ...
    logger.info("scheduler.daily_cleanup.done")


def register_jobs() -> None:
    """Register all scheduled jobs. Call once during lifespan startup."""
    scheduler.add_job(
        daily_cleanup_job,
        trigger=CronTrigger(hour=2, minute=0),
        id="daily_cleanup",
        replace_existing=True,
    )
```

```python
# in app/main.py lifespan:
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.scheduler import register_jobs, scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    register_jobs()
    scheduler.start()
    yield
    scheduler.shutdown()
```
