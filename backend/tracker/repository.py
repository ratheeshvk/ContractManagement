"""repository.py: US-08 read-only queries. Parameterized (%s), never string-built.
Visibility is applied in SQL: see_all, or the caller owns the contract or its master."""
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection

_CONTRACT_FROM = """
    FROM contracts c
    JOIN suppliers s ON s.id = c.supplier_id
    JOIN users o ON o.id = c.owner_id
    LEFT JOIN contracts p ON p.id = c.parent_contract_id
    WHERE (%(see_all)s OR c.owner_id = %(viewer)s OR p.owner_id = %(viewer)s)
"""

_CONTRACT_SELECT = """
    SELECT c.id, c.contract_number, c.contract_kind::text AS contract_kind,
           c.status::text AS status, c.round, c.title, c.contract_type,
           json_build_object('id', s.id, 'name', s.name) AS supplier,
           json_build_object('id', o.id, 'name', o.name) AS owner,
           CASE WHEN p.id IS NULL THEN NULL
                ELSE json_build_object('id', p.id, 'contract_number', p.contract_number)
           END AS parent,
           c.value_usd, c.value_ceiling_usd, c.start_date, c.end_date, c.notice_days,
           c.auto_renew, c.executed_at, c.created_at, c.updated_at
""" + _CONTRACT_FROM


def count_by_status(viewer_id: UUID, see_all: bool) -> dict[str, int]:
    """Count all visible contracts, independently of list pagination."""
    sql = "SELECT c.status::text AS status, count(*) AS count " + _CONTRACT_FROM
    sql += " GROUP BY c.status"
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, {"see_all": see_all, "viewer": viewer_id})
        return {row["status"]: row["count"] for row in cur.fetchall()}


def list_contracts(viewer_id: UUID, see_all: bool, status: Optional[str],
                   kind: Optional[str], limit: int, offset: int) -> list[dict]:
    """One page of the contracts the viewer may see, newest change first, optionally filtered."""
    sql = _CONTRACT_SELECT + """
        AND (%(status)s::contract_status IS NULL OR c.status = %(status)s::contract_status)
        AND (%(kind)s::contract_kind IS NULL OR c.contract_kind = %(kind)s::contract_kind)
        ORDER BY c.updated_at DESC, c.contract_number
        LIMIT %(limit)s OFFSET %(offset)s
    """
    params = {"see_all": see_all, "viewer": viewer_id, "status": status, "kind": kind,
              "limit": limit, "offset": offset}
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, params)
        return cur.fetchall()


def find_visible_contract(contract_id: UUID, viewer_id: UUID, see_all: bool) -> Optional[dict]:
    """The contract, or None if it does not exist or the viewer may not see it."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_CONTRACT_SELECT + " AND c.id = %(id)s",
                    {"see_all": see_all, "viewer": viewer_id, "id": contract_id})
        return cur.fetchone()


def approvals_for(contract_ids: list[UUID]) -> list[dict]:
    """Every approval row of these contracts, with the assigned and deciding users' names."""
    if not contract_ids:
        return []
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT a.contract_id, a.round, a.step::text AS step,
                   a.approver_role::text AS role, a.decision::text AS decision,
                   a.comment, a.created_at, a.decided_at,
                   assignee.name AS assigned_to, decider.name AS decided_by
            FROM approvals a
            LEFT JOIN users assignee ON assignee.id = a.assigned_to
            LEFT JOIN users decider ON decider.id = a.decided_by
            WHERE a.contract_id = ANY(%s)
            ORDER BY a.round DESC, a.step
            """,
            (list(contract_ids),),
        )
        return cur.fetchall()