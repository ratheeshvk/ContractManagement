"""repository.py: the only place that knows SQL. Parameterized (%s), never string-built.
Uses the team's database.get_connection(); rows come back as dicts via dict_row.
One connection = one transaction, so a contract change and its audit row are saved together."""
import json
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection

_CONTRACT_SELECT = """
    SELECT c.id, c.contract_number, c.contract_kind, c.status, c.round, c.supplier_id,
           c.title, c.contract_type, c.value_usd, c.value_ceiling_usd,
           c.start_date, c.end_date, c.notice_days, c.auto_renew, c.owner_id,
           json_build_object('id', u.id, 'name', u.name) AS owner,
           c.created_at, c.updated_at
    FROM contracts c
    JOIN users u ON u.id = c.owner_id
"""


def _audit(cursor, actor_id: UUID, contract_id: Optional[UUID], action: str,
           from_status: Optional[str], to_status: Optional[str],
           result: str = "ALLOWED", detail: Optional[dict] = None) -> None:
    cursor.execute(
        """
        INSERT INTO audit_log (contract_id, actor_id, action, from_status, to_status,
                               result, detail)
        VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb)
        """,
        (contract_id, actor_id, action, from_status, to_status, result,
         json.dumps(detail or {}, default=str)),
    )


def get_active_suppliers() -> list[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, name, category FROM suppliers WHERE status = 'ACTIVE' ORDER BY name")
        return cur.fetchall()


def supplier_is_active(supplier_id: UUID) -> bool:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT 1 FROM suppliers WHERE id = %s AND status = 'ACTIVE'", (supplier_id,))
        return cur.fetchone() is not None


def find_contract(contract_id: UUID) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_CONTRACT_SELECT + " WHERE c.id = %s", (contract_id,))
        return cur.fetchone()


def add_contract(fields: dict, owner_id: UUID) -> dict:
    """Insert a DRAFT (round 0) + its CREATE audit row. contract_number comes from the DB sequence."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            INSERT INTO contracts (contract_kind, supplier_id, owner_id, title, contract_type,
                                   value_usd, value_ceiling_usd, start_date, end_date,
                                   notice_days, auto_renew, status, round)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'DRAFT', 0)
            RETURNING id, contract_number
            """,
            (fields["contract_kind"], fields["supplier_id"], owner_id, fields["title"],
             fields["contract_type"], fields["value_usd"], fields["value_ceiling_usd"],
             fields["start_date"], fields["end_date"], fields["notice_days"],
             fields["auto_renew"]),
        )
        created = cur.fetchone()
        _audit(cur, owner_id, created["id"], "CREATE", None, "DRAFT",
               detail={"contract_number": created["contract_number"], "fields": fields})
        cur.execute(_CONTRACT_SELECT + " WHERE c.id = %s", (created["id"],))
        return cur.fetchone()


def update_draft_contract(contract_id: UUID, fields: dict, user_id: UUID,
                          changes: dict) -> Optional[dict]:
    """Update only if the contract is STILL a Draft. Returns None if nothing was updated."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE contracts
            SET contract_kind = %s, supplier_id = %s, title = %s, contract_type = %s,
                value_usd = %s, value_ceiling_usd = %s, start_date = %s, end_date = %s,
                notice_days = %s, auto_renew = %s, updated_at = now()
            WHERE id = %s AND status = 'DRAFT'
            """,
            (fields["contract_kind"], fields["supplier_id"], fields["title"],
             fields["contract_type"], fields["value_usd"], fields["value_ceiling_usd"],
             fields["start_date"], fields["end_date"], fields["notice_days"],
             fields["auto_renew"], contract_id),
        )
        if cur.rowcount == 0:
            return None
        _audit(cur, user_id, contract_id, "EDIT", "DRAFT", "DRAFT", detail={"changes": changes})
        cur.execute(_CONTRACT_SELECT + " WHERE c.id = %s", (contract_id,))
        return cur.fetchone()


def delete_draft_contract(contract_id: UUID, user_id: UUID, contract_number: str) -> bool:
    """Delete a never-submitted Draft and its documents. Audit rows keep the contract id."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("DELETE FROM contract_documents WHERE contract_id = %s", (contract_id,))
        cur.execute(
            "DELETE FROM contracts WHERE id = %s AND status = 'DRAFT' AND round = 0",
            (contract_id,),
        )
        if cur.rowcount == 0:
            conn.rollback()
            return False
        _audit(cur, user_id, contract_id, "DELETE", "DRAFT", None,
               detail={"contract_number": contract_number})
        return True


def record_denied(contract_id: Optional[UUID], user_id: UUID, action: str, status: Optional[str],
                  code: str, message: str) -> None:
    """A refused attempt: own transaction, so it is kept even though the action is not."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        _audit(cur, user_id, contract_id, action, status, status, result="DENIED",
               detail={"code": code, "message": message})
