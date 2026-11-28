"""deps.py: temporary auth stub for US-01 until US-10 (token login) lands.
The caller sends X-User-Id with a seeded user's id; the role always comes from the database."""
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from fastapi import Depends, Header

import repository
from errors import ForbiddenError, UnauthorizedError


@dataclass
class CurrentUser:
    user_id: UUID
    role: str
    full_name: str


def get_current_user(x_user_id: Optional[str] = Header(default=None, alias="X-User-Id")) -> CurrentUser:
    if not x_user_id:
        raise UnauthorizedError("UNAUTHENTICATED", "Sign in to continue")
    try:
        user_id = UUID(x_user_id)
    except ValueError:
        raise UnauthorizedError("UNAUTHENTICATED", "Unknown user")
    user = repository.get_user(user_id)
    if user is None:
        raise UnauthorizedError("UNAUTHENTICATED", "Unknown user")
    return CurrentUser(user_id=user["id"], role=user["role"], full_name=user["name"])


def require_role(*allowed_roles: str):
    def _checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_roles:
            raise ForbiddenError("ROLE_NOT_ALLOWED", f"Role {user.role} is not allowed")
        return user

    return _checker
