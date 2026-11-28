"""Database connection helpers."""

import os
from pathlib import Path

from dotenv import load_dotenv
from psycopg import connect

# The .env file lives at the repository root, one level above backend/.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def get_connection(env_var: str = "DATABASE_URL", autocommit: bool = False):
    """Return a PostgreSQL connection using the URL in env_var from .env.

    Use it as `with get_connection() as conn:` — the block is one transaction:
    committed on success, rolled back on an exception, then closed.
    """
    database_url = os.getenv(env_var)
    if database_url is None:
        raise RuntimeError(f"{env_var} is not set")
    return connect(database_url, autocommit=autocommit)
