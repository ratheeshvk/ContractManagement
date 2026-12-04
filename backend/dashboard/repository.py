"""Read-only dashboard-specific queries."""

from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection


def unread_count(user_id: UUID) -> int:
    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM notifications WHERE user_id = %s AND NOT is_read",
            (user_id,),
        )
        return cur.fetchone()[0]


def ending_soon(viewer_id: UUID, see_all: bool, within_days: int) -> list[dict]:
    """Visible Active contracts ending between today and `within_days` from now, soonest first.
    Visibility matches the contract list: see_all, or the viewer owns the contract or its master."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT c.id, c.contract_number, c.title, s.name AS supplier,
                   json_build_object('id', o.id, 'name', o.name) AS owner,
                   c.end_date, c.notice_days, c.auto_renew,
                   c.end_date - c.notice_days AS notice_date,
                   c.end_date - current_date AS days_left
            FROM contracts c
            JOIN suppliers s ON s.id = c.supplier_id
            JOIN users o ON o.id = c.owner_id
            LEFT JOIN contracts p ON p.id = c.parent_contract_id
            WHERE (%(see_all)s OR c.owner_id = %(viewer)s OR p.owner_id = %(viewer)s)
              AND c.status = 'ACTIVE'
              AND c.end_date BETWEEN current_date AND current_date + %(within)s
            ORDER BY c.end_date, c.contract_number
            """,
            {"see_all": see_all, "viewer": viewer_id, "within": within_days},
        )
        return cur.fetchall()
