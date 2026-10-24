# guardrail-redis — testing

> Overgenomen uit de Ignite expert-skills (zie MAPPING.md in de kit-root).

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
