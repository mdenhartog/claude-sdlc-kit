# guardrail-redis — testing

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Redis Mock

```python
import fakeredis.aioredis as fakeredis
import pytest_asyncio


@pytest_asyncio.fixture
async def redis_client():
    """In-memory Redis for unit tests."""
    client = fakeredis.FakeRedis()
    yield client
    await client.flushall()
    await client.aclose()
```

---
