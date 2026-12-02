"""Read-only dashboard-specific queries."""

from uuid import UUID

from database import get_connection


def unread_count(user_id: UUID) -> int:
    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM notifications WHERE user_id = %s AND NOT is_read",
            (user_id,),
        )
        return cur.fetchone()[0]
