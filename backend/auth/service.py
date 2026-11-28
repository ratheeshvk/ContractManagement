"""service.py: mock login for seeded users (v1 has no passwords)."""
import repository
from errors import UnauthorizedError

from . import tokens


def login(email: str) -> dict:
    user = repository.get_user_by_email(email)
    if user is None:
        raise UnauthorizedError("INVALID_LOGIN", "No user with that email")
    return {"access_token": tokens.issue(user["id"], user["role"]), "token_type": "bearer",
            "user": user}
