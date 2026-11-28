"""deps.py: US-10 authentication and role checks, used as FastAPI dependencies.
The caller sends `Authorization: Bearer <token>` from POST /api/auth/login. The token only
identifies the user; the role is always re-read from the database on each request."""
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

import audit
import repository
from auth import tokens
from errors import ForbiddenError, UnauthorizedError

_bearer = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    user_id: UUID
    role: str
    full_name: str
    email: Optional[str] = None


def get_current_user(
        credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer)) -> CurrentUser:
    if credentials is None:
        raise UnauthorizedError("UNAUTHENTICATED", "Sign in to continue")
    user = repository.get_user(tokens.user_id_from(credentials.credentials))
    if user is None:
        raise UnauthorizedError("UNAUTHENTICATED", "Unknown user")
    return CurrentUser(user_id=user["id"], role=user["role"], full_name=user["name"],
                       email=user["email"])


def _path_contract_id(request: Request) -> Optional[UUID]:
    try:
        return UUID(request.path_params["contract_id"])
    except (KeyError, ValueError):
        return None


def require_role(*allowed_roles: str, action: str):
    """Route guard for endpoints owned by one role (e.g. execute → PROCUREMENT).
    Refusals are 403 and audited as DENIED, like refusals inside the services."""
    def _checker(request: Request, user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_roles:
            raise audit.deny(user.user_id, action, ForbiddenError(
                "ROLE_NOT_ALLOWED", f"{user.role.title()} users cannot {action.lower()} here"),
                _path_contract_id(request))
        return user

    return _checker
