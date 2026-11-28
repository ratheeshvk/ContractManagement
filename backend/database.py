"""database.py: PostgreSQL connection helper using psycopg (v3)."""
import os
from contextlib import contextmanager
from pathlib import Path

import psycopg
from dotenv import load_dotenv

# Load .env from backend/ or repository root
_BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(_BACKEND_DIR / ".env")
load_dotenv(_BACKEND_DIR.parent / ".env")


def _get_dsn() -> str:
    url = os.getenv("DATABASE_URL")
    if url:
        # Convert SQLAlchemy-style URL if present (postgresql+psycopg:// -> postgresql://)
        return url.replace("postgresql+psycopg://", "postgresql://")

    host = os.getenv("POSTGRES_HOST", "localhost")
    port = os.getenv("POSTGRES_PORT", "5432")
    db = os.getenv("POSTGRES_DB", "northstar_contract_db")
    user = os.getenv("POSTGRES_USER", "postgres")
    password = os.getenv("POSTGRES_PASSWORD", "postgres")
    return f"postgresql://{user}:{password}@{host}:{port}/{db}"


@contextmanager
def get_connection():
    conn = psycopg.connect(_get_dsn())
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()