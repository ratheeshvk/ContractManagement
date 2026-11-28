"""tokens.py: signed bearer tokens (HS256 JWT) carrying the user id and role.
AUTH_SECRET comes from .env; AUTH_TOKEN_HOURS (default 8) sets how long a token lives."""
import os
from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt

from errors import UnauthorizedError

_ALGORITHM = "HS256"


def _secret() -> str:
    secret = os.getenv("AUTH_SECRET")
    if not secret:
        raise RuntimeError("AUTH_SECRET is not set")
    return secret


def issue(user_id: UUID, role: str) -> str:
    now = datetime.now(timezone.utc)
    claims = {"sub": str(user_id), "role": role, "iat": now,
              "exp": now + timedelta(hours=int(os.getenv("AUTH_TOKEN_HOURS", "8")))}
    return jwt.encode(claims, _secret(), algorithm=_ALGORITHM)


def user_id_from(token: str) -> UUID:
    """The token's user id, or 401 if the token is expired, tampered with or malformed."""
    try:
        claims = jwt.decode(token, _secret(), algorithms=[_ALGORITHM], options={"require": ["sub", "exp"]})
        return UUID(claims["sub"])
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError("TOKEN_EXPIRED", "Your session has expired; sign in again")
    except (jwt.InvalidTokenError, ValueError):
        raise UnauthorizedError("UNAUTHENTICATED", "Sign in to continue")
