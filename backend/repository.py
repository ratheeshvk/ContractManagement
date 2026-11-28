"""Data access layer — SQL queries live here."""

from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection


def get_user(user_id: UUID) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, name, email, role::text AS role FROM users WHERE id = %s", (user_id,))
        return cur.fetchone()
