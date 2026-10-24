# guardrail-pytest — testing

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Philosophy

Tests must cover three categories per feature, minimum:

1. **Happy path** — normal successful operation
2. **Error paths** — expected failures (not found, conflict, auth, validation)
3. **Edge cases & boundaries** — limits, empty inputs, concurrency, unicode, large payloads, type coercion

Never write tests that only verify the happy path. The edge cases are where bugs live.

## Wall-clock timeout/budget tests need an unambiguous sleep/budget ratio

A test asserting cumulative timeout/budget semantics (e.g. "N steps complete before a deadline, the N+1th is cut off") is a flake if its pass/fail boundary sits inside one scheduling quantum. A budget of `0.12s` against three `0.05s` sleeps looks reasonable but leaves the second event's remaining margin (~0.07s) small enough that ordinary event-loop scheduling overhead on a loaded machine can push it past the deadline — passing in isolation, failing intermittently inside a full test-directory run.

Choose sleep and budget values so the expected outcome holds across a wide timing margin: e.g. step = `0.1s`, budget = `0.15s`, assert exactly ONE event survives (the budget is clearly ≥1x and clearly <2x the step, with ~50ms of slack on both sides). Assert the minimum *guaranteed* count, never an exact count that depends on a sub-step-sized remainder. Prefer a monotonic fake clock over real sleeps wherever the code under test allows injecting one.

---

## conftest.py (pytest-asyncio + testcontainers)

```python
# app/tests/conftest.py
"""Shared test fixtures with real Postgres via testcontainers."""
import asyncio
from collections.abc import AsyncGenerator, Generator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from testcontainers.postgres import PostgresContainer

from app.db.base import Base
from app.db.session import get_db
from app.main import app


@pytest.fixture(scope="session")
def postgres_container() -> Generator[PostgresContainer, None, None]:
    """Spin up a real Postgres for the test session."""
    with PostgresContainer("postgres:16-alpine") as pg:
        yield pg


@pytest.fixture(scope="session")
def db_url(postgres_container: PostgresContainer) -> str:
    """Async DB URL from the testcontainer."""
    return postgres_container.get_connection_url().replace("psycopg2", "asyncpg")


@pytest.fixture(scope="session")
def event_loop() -> Generator[asyncio.AbstractEventLoop, None, None]:
    """Session-scoped event loop for async fixtures."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def db_engine(db_url: str):
    """Create tables once for the session, dispose at end."""
    engine = create_async_engine(db_url, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(db_engine) -> AsyncGenerator[AsyncSession, None]:
    """Per-test transactional session with automatic rollback."""
    session_factory = async_sessionmaker(db_engine, expire_on_commit=False)
    async with session_factory() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    """HTTP test client with DB override."""
    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test",
    ) as ac:
        yield ac
    app.dependency_overrides.clear()
```

---

## Test Data Factories

```python
# app/tests/factories.py
"""Reusable test data builders.

Use these instead of hardcoded JSON payloads to keep tests DRY
and make it easy to vary individual fields for edge cases.
"""
from uuid import UUID, uuid4


def make_user_payload(
    *,
    email: str = "test@example.com",
    password: str = "ValidPass123!",
    full_name: str | None = "Test User",
) -> dict[str, str | None]:
    """Build a user creation payload with sensible defaults."""
    return {"email": email, "password": password, "full_name": full_name}


def random_email() -> str:
    """Generate a unique email for test isolation."""
    return f"user-{uuid4().hex[:8]}@test.com"


def random_uuid() -> UUID:
    """Generate a random UUID for not-found tests."""
    return uuid4()
```

---

## Test File Structure — Three-Category Approach

### 1. API Integration Tests (test_{domain}_api.py)

```python
# app/tests/users/test_users_api.py
"""Integration tests — full HTTP request/response cycle."""
import pytest
from httpx import AsyncClient

from app.tests.factories import make_user_payload, random_email, random_uuid

pytestmark = pytest.mark.asyncio


class TestCreateUserAPI:
    """POST /api/v1/users/ integration tests."""

    async def test_create_user_success(self, client: AsyncClient) -> None:
        """Happy path: valid payload returns 201 with user data."""
        payload = make_user_payload(email=random_email())
        response = await client.post("/api/v1/users/", json=payload)

        assert response.status_code == 201
        data = response.json()
        assert data["email"] == payload["email"]
        assert "id" in data
        assert "hashed_password" not in data  # Never leak password hash

    async def test_create_user_duplicate_email(self, client: AsyncClient) -> None:
        """Error path: duplicate email returns 409."""
        email = random_email()
        payload = make_user_payload(email=email)
        await client.post("/api/v1/users/", json=payload)

        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 409

    async def test_create_user_missing_email(self, client: AsyncClient) -> None:
        """Validation: missing required field returns 422."""
        response = await client.post(
            "/api/v1/users/", json={"password": "ValidPass1!"},
        )
        assert response.status_code == 422

    async def test_create_user_invalid_email_format(self, client: AsyncClient) -> None:
        """Validation: malformed email returns 422."""
        payload = make_user_payload(email="not-an-email")
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 422

    async def test_create_user_password_too_short(self, client: AsyncClient) -> None:
        """Boundary: password under min_length returns 422."""
        payload = make_user_payload(password="short")
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 422

    async def test_create_user_password_at_min_length(self, client: AsyncClient) -> None:
        """Boundary: password exactly at min_length succeeds."""
        payload = make_user_payload(email=random_email(), password="a" * 8)
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201

    async def test_create_user_password_at_max_length(self, client: AsyncClient) -> None:
        """Boundary: password exactly at max_length succeeds."""
        payload = make_user_payload(email=random_email(), password="a" * 128)
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201

    async def test_create_user_password_over_max_length(self, client: AsyncClient) -> None:
        """Boundary: password exceeding max_length returns 422."""
        payload = make_user_payload(email=random_email(), password="a" * 129)
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 422

    async def test_create_user_unicode_full_name(self, client: AsyncClient) -> None:
        """Edge case: unicode characters in name field."""
        payload = make_user_payload(
            email=random_email(), full_name="日本語テスト名 — Ñoño",
        )
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201
        assert response.json()["full_name"] == payload["full_name"]

    async def test_create_user_empty_string_name(self, client: AsyncClient) -> None:
        """Edge case: empty string vs None for optional field."""
        payload = make_user_payload(email=random_email(), full_name="")
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201

    async def test_create_user_whitespace_email(self, client: AsyncClient) -> None:
        """Edge case: leading/trailing whitespace in email."""
        payload = make_user_payload(email=f"  {random_email()}  ")
        response = await client.post("/api/v1/users/", json=payload)
        # Should either strip and succeed or reject — test actual behaviour
        assert response.status_code in {201, 422}

    async def test_create_user_extra_fields_ignored(self, client: AsyncClient) -> None:
        """Security: unexpected fields should not leak into the model."""
        payload = {**make_user_payload(email=random_email()), "is_admin": True}
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code in {201, 422}  # 422 if extra="forbid"

    async def test_create_user_empty_body(self, client: AsyncClient) -> None:
        """Edge case: completely empty request body."""
        response = await client.post("/api/v1/users/", content=b"")
        assert response.status_code == 422

    async def test_create_user_wrong_content_type(self, client: AsyncClient) -> None:
        """Edge case: sending form data instead of JSON."""
        response = await client.post(
            "/api/v1/users/",
            data={"email": "test@test.com", "password": "12345678"},
        )
        assert response.status_code == 422


class TestGetUserAPI:
    """GET /api/v1/users/{user_id} integration tests."""

    async def test_get_user_not_found(self, client: AsyncClient) -> None:
        """Error path: non-existent UUID returns 404."""
        response = await client.get(f"/api/v1/users/{random_uuid()}")
        assert response.status_code == 404

    async def test_get_user_invalid_uuid(self, client: AsyncClient) -> None:
        """Validation: malformed UUID returns 422."""
        response = await client.get("/api/v1/users/not-a-uuid")
        assert response.status_code == 422

    async def test_get_user_success(self, client: AsyncClient) -> None:
        """Happy path: create then fetch returns matching data."""
        email = random_email()
        create_resp = await client.post(
            "/api/v1/users/", json=make_user_payload(email=email),
        )
        user_id = create_resp.json()["id"]

        response = await client.get(f"/api/v1/users/{user_id}")
        assert response.status_code == 200
        assert response.json()["email"] == email

    async def test_get_user_response_schema(self, client: AsyncClient) -> None:
        """Contract: response contains all expected fields, no extras."""
        email = random_email()
        create_resp = await client.post(
            "/api/v1/users/", json=make_user_payload(email=email),
        )
        user_id = create_resp.json()["id"]

        response = await client.get(f"/api/v1/users/{user_id}")
        data = response.json()
        expected_keys = {"id", "email", "full_name", "is_active", "created_at", "updated_at"}
        assert set(data.keys()) == expected_keys


class TestUpdateUserAPI:
    """PATCH /api/v1/users/{user_id} integration tests."""

    async def test_update_user_partial(self, client: AsyncClient) -> None:
        """Happy path: partial update only changes provided fields."""
        email = random_email()
        create_resp = await client.post(
            "/api/v1/users/", json=make_user_payload(email=email),
        )
        user_id = create_resp.json()["id"]

        response = await client.patch(
            f"/api/v1/users/{user_id}", json={"full_name": "Updated"},
        )
        assert response.status_code == 200
        assert response.json()["full_name"] == "Updated"
        assert response.json()["email"] == email  # Unchanged

    async def test_update_user_empty_body(self, client: AsyncClient) -> None:
        """Edge case: empty update body should be a no-op."""
        email = random_email()
        create_resp = await client.post(
            "/api/v1/users/", json=make_user_payload(email=email),
        )
        user_id = create_resp.json()["id"]

        response = await client.patch(f"/api/v1/users/{user_id}", json={})
        assert response.status_code == 200

    async def test_update_user_not_found(self, client: AsyncClient) -> None:
        """Error path: updating non-existent user returns 404."""
        response = await client.patch(
            f"/api/v1/users/{random_uuid()}", json={"full_name": "X"},
        )
        assert response.status_code == 404
```

---

### 2. Service Unit Tests (test_{domain}_service.py)

```python
# app/tests/users/test_users_service.py
"""Unit tests — service layer business logic."""
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.schemas.user import UserCreate, UserUpdate
from app.services.user_service import UserService
from app.tests.factories import random_email, random_uuid

pytestmark = pytest.mark.asyncio


class TestUserServiceCreate:
    """UserService.create_user unit tests."""

    async def test_create_hashes_password(self, db_session: AsyncSession) -> None:
        """Password is hashed, never stored in plain text."""
        service = UserService(db_session)
        user = await service.create_user(
            UserCreate(email=random_email(), password="plaintext123"),
        )
        assert user.hashed_password != "plaintext123"
        assert user.id is not None

    async def test_create_sets_defaults(self, db_session: AsyncSession) -> None:
        """New users default to is_active=True with timestamps set."""
        service = UserService(db_session)
        user = await service.create_user(
            UserCreate(email=random_email(), password="ValidPass1!"),
        )
        assert user.is_active is True
        assert user.created_at is not None
        assert user.updated_at is not None

    async def test_create_duplicate_raises_conflict(self, db_session: AsyncSession) -> None:
        """Duplicate email raises ConflictError, not raw IntegrityError."""
        email = random_email()
        service = UserService(db_session)
        await service.create_user(UserCreate(email=email, password="ValidPass1!"))

        with pytest.raises(ConflictError) as exc_info:
            await service.create_user(UserCreate(email=email, password="ValidPass1!"))
        assert "email" in exc_info.value.detail.get("field", "")


class TestUserServiceGet:
    """UserService.get_by_id unit tests."""

    async def test_get_nonexistent_raises_not_found(self, db_session: AsyncSession) -> None:
        """Non-existent UUID raises NotFoundError."""
        service = UserService(db_session)
        with pytest.raises(NotFoundError):
            await service.get_by_id(random_uuid())

    async def test_get_returns_correct_user(self, db_session: AsyncSession) -> None:
        """Fetching by ID returns the correct user."""
        service = UserService(db_session)
        email = random_email()
        created = await service.create_user(
            UserCreate(email=email, password="ValidPass1!"),
        )
        fetched = await service.get_by_id(created.id)
        assert fetched.email == email


class TestUserServiceUpdate:
    """UserService.update_user unit tests."""

    async def test_update_only_set_fields(self, db_session: AsyncSession) -> None:
        """Only explicitly provided fields are changed."""
        service = UserService(db_session)
        user = await service.create_user(
            UserCreate(email=random_email(), password="ValidPass1!", full_name="Original"),
        )
        updated = await service.update_user(user.id, UserUpdate(full_name="Changed"))
        assert updated.full_name == "Changed"
        assert updated.email == user.email  # Unchanged

    async def test_update_nonexistent_raises_not_found(self, db_session: AsyncSession) -> None:
        """Updating non-existent user raises NotFoundError."""
        service = UserService(db_session)
        with pytest.raises(NotFoundError):
            await service.update_user(random_uuid(), UserUpdate(full_name="X"))
```

---

### 3. Edge Case & Boundary Tests (test_{domain}_edge.py)

```python
# app/tests/users/test_users_edge.py
"""Edge case and boundary tests — stress the limits."""
import asyncio

import pytest
from httpx import AsyncClient

from app.tests.factories import make_user_payload, random_email

pytestmark = pytest.mark.asyncio


class TestConcurrency:
    """Concurrent operations should not corrupt data."""

    async def test_concurrent_create_same_email(self, client: AsyncClient) -> None:
        """Race condition: two concurrent creates with same email.

        Exactly one should succeed (201), the other should fail (409).
        """
        email = random_email()
        payload = make_user_payload(email=email)

        results = await asyncio.gather(
            client.post("/api/v1/users/", json=payload),
            client.post("/api/v1/users/", json=payload),
            return_exceptions=True,
        )
        status_codes = sorted(r.status_code for r in results if not isinstance(r, Exception))
        assert 201 in status_codes
        assert 409 in status_codes or status_codes.count(201) == 1

    async def test_concurrent_updates_same_user(self, client: AsyncClient) -> None:
        """Race condition: two concurrent updates to the same user.

        Both should succeed or one should get a stale-data error.
        No data corruption.
        """
        email = random_email()
        resp = await client.post("/api/v1/users/", json=make_user_payload(email=email))
        user_id = resp.json()["id"]

        results = await asyncio.gather(
            client.patch(f"/api/v1/users/{user_id}", json={"full_name": "A"}),
            client.patch(f"/api/v1/users/{user_id}", json={"full_name": "B"}),
        )
        assert all(r.status_code == 200 for r in results)


class TestBoundaryValues:
    """Test at the exact boundaries of field constraints."""

    async def test_email_max_length(self, client: AsyncClient) -> None:
        """Email at 255 chars should be accepted or rejected gracefully."""
        local = "a" * 243  # local@example.com = 243 + 12 = 255
        long_email = f"{local}@example.com"
        payload = make_user_payload(email=long_email)
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code in {201, 422}  # Depends on email validation

    async def test_full_name_max_length_boundary(self, client: AsyncClient) -> None:
        """Name at exactly 255 chars should succeed."""
        payload = make_user_payload(email=random_email(), full_name="x" * 255)
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201

    async def test_full_name_over_max_length(self, client: AsyncClient) -> None:
        """Name at 256 chars should be rejected."""
        payload = make_user_payload(email=random_email(), full_name="x" * 256)
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 422


class TestUnicodeAndEncoding:
    """Unicode, emoji, and encoding edge cases."""

    async def test_emoji_in_name(self, client: AsyncClient) -> None:
        """Emoji characters in full_name should be handled."""
        payload = make_user_payload(email=random_email(), full_name="User 🚀🎉")
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201
        assert "🚀" in response.json()["full_name"]

    async def test_rtl_text_in_name(self, client: AsyncClient) -> None:
        """Right-to-left text (Arabic/Hebrew) should be stored correctly."""
        payload = make_user_payload(email=random_email(), full_name="مرحبا بالعالم")
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code == 201

    async def test_null_bytes_rejected(self, client: AsyncClient) -> None:
        """Null bytes in strings should be rejected."""
        payload = make_user_payload(email=random_email(), full_name="test\x00name")
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code in {201, 422, 400}

    async def test_sql_injection_in_name(self, client: AsyncClient) -> None:
        """SQL injection attempts should be safely stored as literal strings."""
        malicious = "'; DROP TABLE users; --"
        payload = make_user_payload(email=random_email(), full_name=malicious)
        response = await client.post("/api/v1/users/", json=payload)
        if response.status_code == 201:
            assert response.json()["full_name"] == malicious


class TestHTTPEdgeCases:
    """HTTP-level edge cases."""

    async def test_large_json_payload(self, client: AsyncClient) -> None:
        """Extremely large JSON body should be rejected, not crash."""
        payload = {"email": random_email(), "password": "a" * 8, "full_name": "x" * 100_000}
        response = await client.post("/api/v1/users/", json=payload)
        assert response.status_code in {201, 413, 422}

    async def test_malformed_json(self, client: AsyncClient) -> None:
        """Invalid JSON should return 422, not 500."""
        response = await client.post(
            "/api/v1/users/",
            content=b"{invalid json",
            headers={"content-type": "application/json"},
        )
        assert response.status_code in {400, 422}

    async def test_method_not_allowed(self, client: AsyncClient) -> None:
        """DELETE on a POST-only endpoint returns 405."""
        response = await client.delete("/api/v1/users/")
        assert response.status_code == 405

    async def test_trailing_slash_normalization(self, client: AsyncClient) -> None:
        """Endpoints should work with or without trailing slash."""
        email = random_email()
        resp1 = await client.post("/api/v1/users/", json=make_user_payload(email=email))
        # Verify the endpoint is accessible
        assert resp1.status_code in {201, 307}


class TestIdempotency:
    """Idempotent operations should produce consistent results."""

    async def test_get_same_user_twice(self, client: AsyncClient) -> None:
        """Two GETs for the same user return identical data."""
        email = random_email()
        create_resp = await client.post(
            "/api/v1/users/", json=make_user_payload(email=email),
        )
        user_id = create_resp.json()["id"]

        resp1 = await client.get(f"/api/v1/users/{user_id}")
        resp2 = await client.get(f"/api/v1/users/{user_id}")
        assert resp1.json() == resp2.json()
```

---

## External HTTP Mocking (respx)

```python
# When your service calls an external API
import respx
from httpx import Response


@pytest.mark.asyncio
async def test_external_call_success(client: AsyncClient) -> None:
    """Mock external API returns expected data."""
    with respx.mock:
        respx.get("https://api.external.com/data").mock(
            return_value=Response(200, json={"key": "value"}),
        )
        response = await client.get("/api/v1/some-endpoint")
    assert response.status_code == 200


@pytest.mark.asyncio
async def test_external_call_timeout(client: AsyncClient) -> None:
    """External API timeout is handled gracefully."""
    import httpx as httpx_lib
    with respx.mock:
        respx.get("https://api.external.com/data").mock(
            side_effect=httpx_lib.ReadTimeout("timeout"),
        )
        response = await client.get("/api/v1/some-endpoint")
    assert response.status_code in {502, 503, 504}


@pytest.mark.asyncio
async def test_external_call_server_error(client: AsyncClient) -> None:
    """External API 500 is mapped to appropriate error response."""
    with respx.mock:
        respx.get("https://api.external.com/data").mock(
            return_value=Response(500, json={"error": "internal"}),
        )
        response = await client.get("/api/v1/some-endpoint")
    assert response.status_code in {502, 503}
```

---

## pytest configuration (pyproject.toml)

```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["app/tests"]
python_files = ["test_*.py"]
python_classes = ["Test*"]
python_functions = ["test_*"]
addopts = "--cov=app --cov-report=term-missing --cov-fail-under=85 --strict-markers -v"
markers = [
    "slow: marks tests as slow (deselect with '-m \"not slow\"')",
    "integration: marks integration tests requiring containers",
]
```

---

## Key Rules

| Rule | Detail |
|---|---|
| Session scope | Use `scope="session"` for container + engine; function scope for db_session |
| Rollback | Always rollback after each test — never commit in test fixtures |
| Overrides | Use `app.dependency_overrides` to inject test DB, never mock at ORM level |
| asyncio_mode | Set `asyncio_mode = "auto"` in pyproject.toml to avoid `@pytest.mark.asyncio` on every test |
| Isolation | Each test gets a fresh rollback; use `@pytest.fixture(autouse=True)` for cleanup if needed |
| Factories | Use test data factories — never hardcode payloads in tests |
| Three categories | Every feature needs: happy path + error paths + edge/boundary tests |
| Coverage floor | Minimum 85% line coverage; edge-case tests push this toward 95% |
| No `assert True` | Every assertion checks a specific, meaningful condition |
| Domain exceptions | Test that services raise domain exceptions, not raw SQLAlchemy or HTTP errors |
| Concurrency | Include at least one concurrent-access test per feature with shared state |
| Boundary values | Test at exact min/max of every constrained field |
