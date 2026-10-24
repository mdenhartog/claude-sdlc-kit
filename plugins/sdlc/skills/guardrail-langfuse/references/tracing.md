# guardrail-langfuse — tracing

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Initialisation (app/core/tracing.py)

```python
# app/core/tracing.py
import logging

from langfuse import Langfuse
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor

from app.config import settings

logger = logging.getLogger(__name__)

_langfuse: Langfuse | None = None


def init_tracing(app=None, engine=None) -> None:
    """Call once at app startup inside lifespan."""
    global _langfuse

    # Langfuse client (SDK v4 — no .configure(), use constructor)
    _langfuse = Langfuse(
        public_key=settings.langfuse_public_key,
        secret_key=settings.langfuse_secret_key,
        host=settings.langfuse_host,
    )
    logger.info("tracing.langfuse.init")

    # OpenTelemetry provider
    provider = TracerProvider()
    exporter = OTLPSpanExporter(endpoint=f"{settings.langfuse_host}/api/public/otel/v1/traces")
    provider.add_span_processor(BatchSpanProcessor(exporter))
    trace.set_tracer_provider(provider)

    # Auto-instrumentation
    if app:
        FastAPIInstrumentor.instrument_app(app)
    HTTPXClientInstrumentor().instrument()
    if engine:
        SQLAlchemyInstrumentor().instrument(engine=engine.sync_engine)

    logger.info("tracing.otel.init")


def get_langfuse() -> Langfuse:
    if _langfuse is None:
        raise RuntimeError("Tracing not initialised — call init_tracing() in lifespan")
    return _langfuse


async def flush_tracing() -> None:
    """Call at app shutdown."""
    if _langfuse:
        _langfuse.flush()
```

---

## main.py lifespan (complete)

```python
# app/main.py
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.tracing import init_tracing, flush_tracing
from app.core.scheduler import scheduler, register_jobs
from app.core.logging import setup_logging
from app.db.session import engine
from app.routers import users  # add your routers


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    init_tracing(app=app, engine=engine)
    register_jobs()
    scheduler.start()
    yield
    scheduler.shutdown()
    await flush_tracing()


app = FastAPI(title="MyApp", lifespan=lifespan)
app.include_router(users.router, prefix="/api/v1")
```

---

## @observe decorator — rules

Langfuse SDK v4 uses `langfuse.decorators`:

```python
from langfuse.decorators import observe, langfuse_context
```

### Service method (standard pattern)

```python
@observe(name="domain_service.operation")   # snake_case, domain.operation
async def my_method(self, param: str) -> MyModel:
    langfuse_context.update_current_observation(
        input={"param": param},
        metadata={"domain": "domain_name", "layer": "service"},
    )
    # ... logic ...
    langfuse_context.update_current_observation(output={"result_id": str(result.id)})
    return result
```

### Agent call

```python
@observe(name="agent_name.run", as_type="generation")
async def run_agent(prompt: str, deps: AgentDeps) -> ResultType:
    langfuse_context.update_current_observation(
        input={"prompt_length": len(prompt)},
        model="claude-sonnet-4-20250514",
        metadata={"agent": "agent_name"},
    )
    result = await my_agent.run(prompt, deps=deps)
    langfuse_context.update_current_observation(
        output=result.data.model_dump(),
        usage={"input": result.usage().request_tokens, "output": result.usage().response_tokens},
    )
    return result.data
```

### Router endpoint (optional — for top-level trace)

```python
@router.post("/")
@observe(name="router.users.create")
async def create_user(...):
    ...
```

---

## Naming conventions

| Layer | Pattern | Example |
|---|---|---|
| Service method | `{domain}_service.{verb}` | `user_service.create` |
| Agent run | `{agent_name}.run` | `summarise_agent.run` |
| Scheduler job | `scheduler.{job_name}` | `scheduler.daily_cleanup` |
| Router (optional) | `router.{domain}.{verb}` | `router.users.create` |

---

## Sentry integration (add to init_tracing)

```python
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration

if settings.sentry_dsn:
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        integrations=[FastApiIntegration(), SqlalchemyIntegration()],
        traces_sample_rate=0.1,
    )
```
