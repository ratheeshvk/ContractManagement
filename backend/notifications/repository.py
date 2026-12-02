"""Notification reads and recipient-scoped updates."""

from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection


def list_for(user_id: UUID, unread: Optional[bool]) -> list[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT n.id, n.type::text AS type, n.contract_id, c.contract_number,
                   n.message, n.is_read, n.created_at, n.read_at
            FROM notifications n
            LEFT JOIN contracts c ON c.id = n.contract_id
            WHERE n.user_id = %(user_id)s
              AND (%(unread)s::boolean IS NULL OR n.is_read = NOT %(unread)s::boolean)
            ORDER BY n.created_at DESC, n.id DESC
            """,
            {"user_id": user_id, "unread": unread},
        )
        return cur.fetchall()


def mark_read(notification_id: UUID, user_id: UUID) -> tuple[Optional[dict], bool]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE notifications n
            SET is_read = TRUE, read_at = COALESCE(n.read_at, now())
            WHERE n.id = %s AND n.user_id = %s
            RETURNING n.id, n.type::text AS type, n.contract_id, n.message,
                      n.is_read, n.created_at, n.read_at
            """,
            (notification_id, user_id),
        )
        row = cur.fetchone()
        if row is None:
            cur.execute("SELECT 1 FROM notifications WHERE id = %s", (notification_id,))
            return None, cur.fetchone() is not None
        cur.execute("SELECT contract_number FROM contracts WHERE id = %s", (row["contract_id"],))
        contract = cur.fetchone()
        row["contract_number"] = contract["contract_number"] if contract else None
        return row, True


def mark_all_read(user_id: UUID) -> int:
    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            """
            UPDATE notifications
            SET is_read = TRUE, read_at = COALESCE(read_at, now())
            WHERE user_id = %s AND NOT is_read
            """,
            (user_id,),
        )
        return cur.rowcount
