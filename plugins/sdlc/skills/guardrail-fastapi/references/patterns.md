# guardrail-fastapi — patterns

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Domain Exception Hierarchy

```python
# app/core/exceptions.py
"""Domain exception hierarchy.

Services raise these; routers catch and map to HTTP responses.
Never raise HTTPException from service layer.
"""
from typing import Any


class AppError(Exception):
    """Base exception for all domain errors."""

    def __init__(self, message: str, *, detail: dict[str, Any] | None = None) -> None:
        self.message = message
        self.detail = detail or {}
        super().__init__(message)


class NotFoundError(AppError):
    """Raised when an entity is not found."""

    def __init__(self, entity: str, identifier: Any) -> None:
        super().__init__(
            f"{entity} not found: {identifier}",
            detail={"entity": entity, "id": str(identifier)},
        )


class ConflictError(AppError):
    """Raised on uniqueness violations (duplicate email, etc.)."""

    def __init__(self, entity: str, field: str, value: Any) -> None:
        super().__init__(
            f"{entity} conflict on {field}: {value}",
            detail={"entity": entity, "field": field, "value": str(value)},
        )


class ValidationError(AppError):
    """Raised for business-rule validation failures."""


class AuthorizationError(AppError):
    """Raised when the user lacks permission for an action."""


class ExternalServiceError(AppError):
    """Raised when an external API call fails."""

    def __init__(self, service: str, message: str) -> None:
        super().__init__(
            f"External service error ({service}): {message}",
            detail={"service": service},
        )
```

### Router exception handler registration

```python
# app/main.py (add to app factory)
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.core.exceptions import AppError, AuthorizationError, ConflictError, NotFoundError

def register_exception_handlers(app: FastAPI) -> None:
    """Map domain exceptions to HTTP responses."""

    @app.exception_handler(NotFoundError)
    async def not_found_handler(_request: Request, exc: NotFoundError) -> JSONResponse:
        return JSONResponse(status_code=404, content={"error": exc.message, **exc.detail})

    @app.exception_handler(ConflictError)
    async def conflict_handler(_request: Request, exc: ConflictError) -> JSONResponse:
        return JSONResponse(status_code=409, content={"error": exc.message, **exc.detail})

    @app.exception_handler(AuthorizationError)
    async def auth_handler(_request: Request, exc: AuthorizationError) -> JSONResponse:
        return JSONResponse(status_code=403, content={"error": exc.message})

    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=400, content={"error": exc.message, **exc.detail})
```

---

## FastAPI Router

```python
# app/routers/users.py
"""User API endpoints."""
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.dependencies import get_current_user
from app.schemas.user import UserCreate, UserResponse, UserUpdate
from app.services.user_service import UserService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/users", tags=["users"])


def get_user_service(db: AsyncSession = Depends(get_db)) -> UserService:
    """Factory for UserService injection."""
    return UserService(db)


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    data: UserCreate,
    service: UserService = Depends(get_user_service),
) -> UserResponse:
    """Create a new user account."""
    user = await service.create_user(data)
    return UserResponse.model_validate(user)


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: UUID,
    service: UserService = Depends(get_user_service),
    _current_user: object = Depends(get_current_user),
) -> UserResponse:
    """Fetch a user by ID."""
    user = await service.get_by_id(user_id)
    return UserResponse.model_validate(user)


@router.patch("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: UUID,
    data: UserUpdate,
    service: UserService = Depends(get_user_service),
    _current_user: object = Depends(get_current_user),
) -> UserResponse:
    """Partially update a user."""
    user = await service.update_user(user_id, data)
    return UserResponse.model_validate(user)
```

**Nullable + clearable fields — `is not None` is not enough.** In a partial-update schema every field defaults to `None`, so `field is not None` cannot tell "client omitted this key" apart from "client explicitly sent `null` to clear it" — both parse to `None`. For any field that is both `Optional[X] = None` *and* meant to be explicitly clearable via the API (not just optional-on-create), branch on field presence instead:

```python
# Service layer — wrong: `is not None` silently no-ops an explicit `{"budget_eur": null}`
if data.budget_eur is not None:
    user.budget_eur = data.budget_eur

# Correct: distinguish "omitted" from "explicitly null" via model_fields_set
if "budget_eur" in data.model_fields_set:
    user.budget_eur = data.budget_eur  # may legitimately be None here — that's the clear path
```

A guard built on `is not None` returns 200 on a clear request while silently leaving the stored value unchanged — and skips any audit-log write gated on the same guard. Review every field on a PATCH handler for this: if the DB column is nullable AND the API contract ever needs to null it out again, use `model_fields_set` (or `data.model_dump(exclude_unset=True)` membership), not `is not None`.

---
