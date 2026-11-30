"""repository.py: US-11 read-only queries on audit_log. Parameterized, never string-built.
The app user can only SELECT and INSERT audit_log, so nothing here could change a row anyway."""
from datetime import datetime
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection

_AUDIT_SELECT = """
    SELECT a.id, a.contract_id, c.contract_number,
           json_build_object('id', u.id, 'name', u.name) AS actor,
           a.action, a.from_status::text AS from_status, a.to_status::text AS to_status,
           a.result::text AS result, a.detail, a.created_at
    FROM audit_log a
    JOIN users u ON u.id = a.actor_id
    LEFT JOIN contracts c ON c.id = a.contract_id
"""


def find_contract_owner(contract_id: UUID) -> Optional[dict]:
    """The contract's id, number and owner, or None if it does not exist."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, contract_number, owner_id, status::text AS status "
                    "FROM contracts WHERE id = %s", (contract_id,))
        return cur.fetchone()


def entries_for_contract(contract_id: UUID) -> list[dict]:
    """Every audit row of one contract, oldest first."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_AUDIT_SELECT + " WHERE a.contract_id = %s ORDER BY a.created_at, a.id",
                    (contract_id,))
        return cur.fetchall()


def search_entries(since: Optional[datetime], before: Optional[datetime],
                   result: Optional[str], contract_id: Optional[UUID],
                   limit: int, offset: int) -> list[dict]:
    """One page of audit rows matching every given filter, newest first. `before` is exclusive."""
    sql = _AUDIT_SELECT + """
        WHERE (%(since)s::timestamptz IS NULL OR a.created_at >= %(since)s)
          AND (%(before)s::timestamptz IS NULL OR a.created_at < %(before)s)
          AND (%(result)s::audit_result IS NULL OR a.result = %(result)s::audit_result)
          AND (%(contract_id)s::uuid IS NULL OR a.contract_id = %(contract_id)s)
        ORDER BY a.created_at DESC, a.id DESC
        LIMIT %(limit)s OFFSET %(offset)s
    """
    params = {"since": since, "before": before, "result": result, "contract_id": contract_id,
              "limit": limit, "offset": offset}
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, params)
        return cur.fetchall()
