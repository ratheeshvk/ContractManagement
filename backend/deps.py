"""deps.py: temporary auth/role stub for US-01 until US-10 lands."""
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, Header

from errors import ForbiddenError


@dataclass
class CurrentUser:
    user_id: int
    role: str
    full_name: str = "Requester User"


def get_current_user(
    x_user_id: Optional[int] = Header(default=1, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(default="BUSINESS_OWNER", alias="X-User-Role"),
) -> CurrentUser:
    """Defaults to user_id=1 (BUSINESS_OWNER), or override via X-User-Id / X-User-Role headers."""
    return CurrentUser(user_id=x_user_id or 1, role=(x_user_role or "BUSINESS_OWNER").upper())


def require_role(*allowed_roles: str):
    def _checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_roles:
            raise ForbiddenError("ROLE_NOT_ALLOWED", f"Role {user.role} is not allowed")
        return user

    return _checker