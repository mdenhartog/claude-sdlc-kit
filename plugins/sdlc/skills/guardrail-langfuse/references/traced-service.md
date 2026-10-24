# guardrail-langfuse — traced-service

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Async Service with Langfuse

```python
# app/services/user_service.py
import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from langfuse.decorators import langfuse_context, observe

from app.core.exceptions import ConflictError, NotFoundError
from app.core.security import hash_password
from app.models.user import User
from app.schemas.user import UserCreate, UserUpdate

logger = logging.getLogger(__name__)


class UserService:
    """Business logic for user operations."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    @observe(name="user_service.create")
    async def create_user(self, data: UserCreate) -> User:
        """Create a new user with hashed password.

        Args:
            data: Validated user creation payload.

        Returns:
            The newly created User ORM instance.

        Raises:
            ConflictError: If the email already exists.
        """
        langfuse_context.update_current_observation(
            input={"email": data.email},
            metadata={"domain": "users"},
        )
        logger.debug("user_service.create.start", extra={"email": data.email})

        user = User(
            email=data.email,
            hashed_password=hash_password(data.password),
            full_name=data.full_name,
        )
        self.db.add(user)
        try:
            await self.db.commit()
        except IntegrityError as err:
            await self.db.rollback()
            raise ConflictError("User", "email", data.email) from err
        await self.db.refresh(user)

        langfuse_context.update_current_observation(output={"user_id": str(user.id)})
        logger.info("user_service.create.success", extra={"user_id": str(user.id)})
        return user

    @observe(name="user_service.get_by_id")
    async def get_by_id(self, user_id: UUID) -> User:
        """Fetch a user by ID.

        Args:
            user_id: UUID of the user to fetch.

        Returns:
            The User ORM instance.

        Raises:
            NotFoundError: If the user does not exist.
        """
        langfuse_context.update_current_observation(
            input={"user_id": str(user_id)},
        )
        result = await self.db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if user is None:
            raise NotFoundError("User", user_id)
        return user

    @observe(name="user_service.update")
    async def update_user(self, user_id: UUID, data: UserUpdate) -> User:
        """Partially update a user.

        Args:
            user_id: UUID of the user to update.
            data: Fields to update (only set fields are applied).

        Returns:
            The updated User ORM instance.

        Raises:
            NotFoundError: If the user does not exist.
            ConflictError: If the new email already exists.
        """
        langfuse_context.update_current_observation(
            input={"user_id": str(user_id), "fields": list(data.model_fields_set)},
        )
        user = await self.get_by_id(user_id)

        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(user, field, value)

        try:
            await self.db.commit()
        except IntegrityError as err:
            await self.db.rollback()
            raise ConflictError("User", "email", data.email) from err
        await self.db.refresh(user)
        return user
```

---
