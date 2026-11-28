"""Data access layer — SQL queries live here."""

import json
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection

_USER_SELECT = "SELECT id, name, email, role::text AS role FROM users"


def get_user(user_id: UUID) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_USER_SELECT + " WHERE id = %s", (user_id,))
        return cur.fetchone()


def get_user_by_email(email: str) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_USER_SELECT + " WHERE lower(email) = %s", (email,))
        return cur.fetchone()


def write_audit(cursor, actor_id: UUID, contract_id: Optional[UUID], action: str,
                from_status: Optional[str], to_status: Optional[str],
                result: str = "ALLOWED", detail: Optional[dict] = None) -> None:
    """Insert one audit_log row on the caller's cursor, inside the caller's transaction."""
    cursor.execute(
        """
        INSERT INTO audit_log (contract_id, actor_id, action, from_status, to_status,
                               result, detail)
        VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb)
        """,
        (contract_id, actor_id, action, from_status, to_status, result,
         json.dumps(detail or {}, default=str)),
    )


def record_denied(contract_id: Optional[UUID], user_id: UUID, action: str, status: Optional[str],
                  code: str, message: str) -> None:
    """A refused attempt: own transaction, so it is kept even though the action is not."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        write_audit(cur, user_id, contract_id, action, status, status, result="DENIED",
                    detail={"code": code, "message": message})
