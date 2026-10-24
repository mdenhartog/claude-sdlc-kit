# guardrail-fastmcp — fastmcp

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Installation (add to requirements.txt)

```
mcp>=1.0.0          # includes FastMCP
fastmcp>=2.0.0      # standalone FastMCP package (pick one of the two)
```

Use `mcp[cli]` during development to be able to run the MCP Inspector:
```
mcp[cli]>=1.0.0
```

---

## Project structure (layer-based, alongside the existing app/)

```
app/
└── mcp/
    ├── server.py          # FastMCP instance + lifespan
    ├── tools/
    │   └── {domain}.py    # @mcp.tool handlers per domain
    ├── resources/
    │   └── {domain}.py    # @mcp.resource handlers
    └── schemas/
        └── {domain}.py    # Pydantic v2 input/output models for tools
```

The MCP server runs alongside the FastAPI app — separate process or via `mcp run`.

---

## Canonical server setup (app/mcp/server.py)

```python
# app/mcp/server.py
import logging
from contextlib import asynccontextmanager
from typing import Any

from fastmcp import FastMCP
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import settings
from app.core.logging import setup_logging
from app.core.tracing import init_tracing

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(server: FastMCP) -> Any:
    setup_logging()
    engine = create_async_engine(settings.database_url)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    init_tracing(engine=engine)

    logger.info("mcp_server.startup")
    yield {"session_factory": session_factory, "engine": engine}

    await engine.dispose()
    logger.info("mcp_server.shutdown")


mcp = FastMCP(
    name="myapp_mcp",           # convention: {service}_mcp
    lifespan=lifespan,
)

# Register tools (import modules so the decorators run)
from app.mcp.tools import users, documents  # noqa: E402, F401

# Transport:
# stdio  → mcp.run()                           (local integration, Claude Desktop)
# HTTP   → mcp.run(transport="streamable_http", port=8001)  (remote, multi-client)

if __name__ == "__main__":
    mcp.run()  # stdio default; set transport="streamable_http" for remote
```

---

## Tool definition (app/mcp/tools/users.py)

```python
# app/mcp/tools/users.py
import json
import logging
from uuid import UUID

from fastmcp import Context
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from langfuse.decorators import observe, langfuse_context

from app.mcp.server import mcp
from app.services.user_service import UserService

logger = logging.getLogger(__name__)


# --- Input schemas (Pydantic v2) ---

class GetUserInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    user_id: UUID = Field(..., description="User UUID")


class CreateUserInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: EmailStr = Field(..., description="Email address of the new user")
    full_name: str | None = Field(default=None, description="Full name", max_length=255)
    password: str = Field(..., description="Password (min. 8 characters)", min_length=8)


class ListUsersInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    limit: int = Field(default=20, ge=1, le=100, description="Max number of results")
    offset: int = Field(default=0, ge=0, description="Pagination offset")


# --- Tools ---

@mcp.tool(
    name="get_user",
    annotations={
        "title": "Get User by ID",
        "readOnlyHint": True,
        "destructiveHint": False,
        "idempotentHint": True,
        "openWorldHint": False,
    },
)
@observe(name="mcp.tool.get_user")
async def get_user(params: GetUserInput, ctx: Context) -> str:
    """Get a user by UUID.

    Args:
        params: GetUserInput with user_id (UUID)

    Returns:
        JSON string with user data or an error message.
    """
    langfuse_context.update_current_observation(
        input={"user_id": str(params.user_id)},
        metadata={"layer": "mcp_tool", "tool": "get_user"},
    )
    session_factory = ctx.request_context.lifespan_state["session_factory"]

    async with session_factory() as db:
        service = UserService(db)
        user = await service.get_by_id(params.user_id)

    if not user:
        return json.dumps({"error": f"User {params.user_id} not found."})

    result = {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat(),
    }
    langfuse_context.update_current_observation(output=result)
    return json.dumps(result, indent=2)


@mcp.tool(
    name="list_users",
    annotations={
        "title": "List Users",
        "readOnlyHint": True,
        "destructiveHint": False,
        "idempotentHint": True,
        "openWorldHint": False,
    },
)
@observe(name="mcp.tool.list_users")
async def list_users(params: ListUsersInput, ctx: Context) -> str:
    """Get a paginated list of users.

    Returns:
        JSON string with items[], total, offset, has_more.
    """
    langfuse_context.update_current_observation(
        input={"limit": params.limit, "offset": params.offset},
        metadata={"layer": "mcp_tool", "tool": "list_users"},
    )
    session_factory = ctx.request_context.lifespan_state["session_factory"]

    async with session_factory() as db:
        service = UserService(db)
        users, total = await service.list_users(limit=params.limit, offset=params.offset)

    result = {
        "total": total,
        "count": len(users),
        "offset": params.offset,
        "has_more": total > params.offset + len(users),
        "items": [
            {"id": str(u.id), "email": u.email, "full_name": u.full_name}
            for u in users
        ],
    }
    langfuse_context.update_current_observation(output={"count": result["count"]})
    return json.dumps(result, indent=2)


@mcp.tool(
    name="create_user",
    annotations={
        "title": "Create User",
        "readOnlyHint": False,
        "destructiveHint": False,
        "idempotentHint": False,
        "openWorldHint": False,
    },
)
@observe(name="mcp.tool.create_user")
async def create_user(params: CreateUserInput, ctx: Context) -> str:
    """Create a new user.

    Returns:
        JSON string with the created user or an error message.
    """
    langfuse_context.update_current_observation(
        input={"email": params.email},
        metadata={"layer": "mcp_tool", "tool": "create_user"},
    )
    from app.schemas.user import UserCreate

    session_factory = ctx.request_context.lifespan_state["session_factory"]

    async with session_factory() as db:
        service = UserService(db)
        try:
            user = await service.create_user(
                UserCreate(email=params.email, password=params.password, full_name=params.full_name)
            )
        except Exception as e:
            logger.error("mcp.tool.create_user.error", extra={"error": str(e)})
            return json.dumps({"error": f"Creation failed: {type(e).__name__}: {e}"})

    result = {"id": str(user.id), "email": user.email, "created_at": user.created_at.isoformat()}
    langfuse_context.update_current_observation(output=result)
    return json.dumps(result, indent=2)
```

---

## Resource definition (app/mcp/resources/users.py)

Use resources for **simple data access** without complex business logic.

```python
# app/mcp/resources/users.py
import json
from uuid import UUID

from fastmcp import Context

from app.mcp.server import mcp
from app.services.user_service import UserService


@mcp.resource("users://{user_id}/profile")
async def user_profile_resource(user_id: UUID, ctx: Context) -> str:
    """User profile as an MCP resource (URI template).

    URI: users://{user_id}/profile
    Use resources for read-only, stable data — use tools for actions.
    """
    session_factory = ctx.request_context.lifespan_state["session_factory"]
    async with session_factory() as db:
        service = UserService(db)
        user = await service.get_by_id(user_id)

    if not user:
        return json.dumps({"error": "Not found"})

    return json.dumps({
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
    })
```

---

## Error handling helper

```python
# app/mcp/utils.py
import httpx


def handle_tool_error(e: Exception) -> str:
    """Consistent error formatting for all tools."""
    import json
    if isinstance(e, httpx.HTTPStatusError):
        codes = {404: "Not found.", 403: "No access.", 429: "Rate limit reached."}
        msg = codes.get(e.response.status_code, f"HTTP {e.response.status_code}")
        return json.dumps({"error": msg})
    if isinstance(e, httpx.TimeoutException):
        return json.dumps({"error": "Request timed out. Try again."})
    return json.dumps({"error": f"{type(e).__name__}: {e}"})
```

---

## Transport & deployment

```bash
# Run locally (stdio — for Claude Desktop / MCP Inspector)
python -m app.mcp.server

# HTTP transport (for remote access, multi-client)
# In server.py: mcp.run(transport="streamable_http", port=8001)

# Development: MCP Inspector
npx @modelcontextprotocol/inspector python -m app.mcp.server

# Claude Desktop config (~/.claude/claude_desktop_config.json)
{
  "mcpServers": {
    "myapp": {
      "command": "python",
      "args": ["-m", "app.mcp.server"],
      "cwd": "/path/to/project"
    }
  }
}
```

---

## Naming conventions

| Element | Pattern | Example |
|---|---|---|
| Server name | `{service}_mcp` | `myapp_mcp` |
| Tool name | `{verb}_{entity}` | `get_user`, `list_orders` |
| Langfuse span | `mcp.tool.{tool_name}` | `mcp.tool.get_user` |
| Resource URI | `{entity}://{id}/{aspect}` | `users://{user_id}/profile` |
| Input schema | `{Action}{Entity}Input` | `CreateUserInput` |

---

## Decision table: Tool vs Resource vs FastAPI endpoint

| Situation | Choice |
|---|---|
| LLM performs an action (create, update, delete) | Tool |
| LLM reads data with a simple URI | Resource |
| Complex query with multiple params + validation | Tool |
| External HTTP client (browser, mobile app) | FastAPI endpoint |
| Structured pagination needed | Tool |
| Stable, near-static data | Resource |

---

## Quality checklist

- [ ] Server name follows the `{service}_mcp` convention
- [ ] Every tool has `name` and `annotations` in the decorator
- [ ] `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint` set correctly
- [ ] All input via a Pydantic `BaseModel` with `Field()` + `description`
- [ ] `extra="forbid"` on all input models
- [ ] Every tool/resource is `async def`
- [ ] DB session via `ctx.request_context.lifespan_state["session_factory"]`
- [ ] Every tool has an `@observe(name="mcp.tool.{name}")` Langfuse decorator
- [ ] Error messages are actionable (not generic exceptions)
- [ ] Tools return `json.dumps(...)` (string), never raw dicts
- [ ] Lifespan initialises engine + session_factory + tracing
