"""Business rules — sits between the API layer and the repository."""

import repository  # noqa: F401


def health() -> dict:
    return {"status": "ok"}
