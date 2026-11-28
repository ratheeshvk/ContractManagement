"""repository.py: the only place that knows SQL. Parameterized (%s), never string-built.
Uses the team's database.get_connection(); rows come back as dicts via dict_row.
One connection = one transaction, so a contract change and its audit row are saved together."""
import json
from typing import Optional

from psycopg.rows import dict_row

from database import get_connection

# Database columns are aliased to the API field names used in the user story.
_CONTRACT_SELECT = """
    SELECT c.contract_id, c.contract_number, c.contract_kind,
           c.contract_status AS status, c.round, c.supplier_id,
           c.contract_name AS title, c.contract_type, c.value_usd,
           c.start_date, c.expiry_date AS end_date,
           c.notice_period_days AS notice_days, c.notice_deadline, c.auto_renew,
           c.owner_user_id AS owner_id, u.full_name AS owner_name,
           c.created_at, c.updated_at
    FROM contracts c
    JOIN users u ON u.user_id = c.owner_user_id
"""


def _audit(cursor, user_id: int, contract_id: Optional[int], action: str,
           old: Optional[dict] = None, new: Optional[dict] = None,
           entity_id: Optional[int] = None) -> None:
    cursor.execute(
        """
        INSERT INTO audit_logs (user_id, contract_id, action, entity_type, entity_id,
                                old_values, new_values)
        VALUES (%s, %s, %s, 'CONTRACT', %s, %s::jsonb, %s::jsonb)
        """,
        (user_id, contract_id, action, entity_id if entity_id is not None else contract_id,
         json.dumps(old, default=str) if old is not None else None,
         json.dumps(new, default=str) if new is not None else None),
    )


def get_active_suppliers() -> list[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT supplier_id, supplier_name FROM suppliers
                       WHERE supplier_status = 'ACTIVE' ORDER BY supplier_name""")
        return cur.fetchall()


def supplier_is_active(supplier_id: int) -> bool:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT 1 FROM suppliers WHERE supplier_id = %s AND supplier_status = 'ACTIVE'",
                    (supplier_id,))
        return cur.fetchone() is not None


def find_contract(contract_id: int) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_CONTRACT_SELECT + " WHERE c.contract_id = %s", (contract_id,))
        return cur.fetchone()


def add_contract(fields: dict, owner_id: int) -> dict:
    """Insert a DRAFT (round 0) + its CREATE audit row. contract_number comes from the DB sequence."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            INSERT INTO contracts (contract_kind, supplier_id, contract_name, contract_type,
                                   value_usd, owner_user_id, start_date, expiry_date,
                                   notice_period_days, notice_deadline, auto_renew,
                                   contract_status, round)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'DRAFT', 0)
            RETURNING contract_id
            """,
            (fields["contract_kind"], fields["supplier_id"], fields["title"],
             fields["contract_type"], fields["value_usd"], owner_id, fields["start_date"],
             fields["end_date"], fields["notice_days"], fields["notice_deadline"],
             fields["auto_renew"]),
        )
        contract_id = cur.fetchone()["contract_id"]
        _audit(cur, owner_id, contract_id, "CREATE", new=fields)
        cur.execute(_CONTRACT_SELECT + " WHERE c.contract_id = %s", (contract_id,))
        return cur.fetchone()


def update_draft_contract(contract_id: int, fields: dict, user_id: int,
                          old_values: dict) -> Optional[dict]:
    """Update only if the contract is STILL a Draft. Returns None if nothing was updated."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE contracts
            SET contract_kind = %s, supplier_id = %s, contract_name = %s, contract_type = %s,
                value_usd = %s, start_date = %s, expiry_date = %s, notice_period_days = %s,
                notice_deadline = %s, auto_renew = %s, updated_at = NOW()
            WHERE contract_id = %s AND contract_status = 'DRAFT'
            """,
            (fields["contract_kind"], fields["supplier_id"], fields["title"],
             fields["contract_type"], fields["value_usd"], fields["start_date"],
             fields["end_date"], fields["notice_days"], fields["notice_deadline"],
             fields["auto_renew"], contract_id),
        )
        if cur.rowcount == 0:
            return None
        _audit(cur, user_id, contract_id, "EDIT", old=old_values,
               new={k: fields[k] for k in old_values})
        cur.execute(_CONTRACT_SELECT + " WHERE c.contract_id = %s", (contract_id,))
        return cur.fetchone()


def delete_draft_contract(contract_id: int, user_id: int, contract_number: str) -> bool:
    """Delete a never-submitted Draft. Audit rows survive (contract_id becomes NULL)."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("DELETE FROM contract_versions WHERE contract_id = %s", (contract_id,))
        cur.execute(
            "DELETE FROM contracts WHERE contract_id = %s AND contract_status = 'DRAFT' AND round = 0",
            (contract_id,),
        )
        if cur.rowcount == 0:
            conn.rollback()
            return False
        _audit(cur, user_id, None, "DELETE", old={"contract_number": contract_number},
               entity_id=contract_id)
        return True


def record_denied(contract_id: int, user_id: int, action: str, code: str) -> None:
    """audit_logs has no ALLOWED/DENIED column, so a refused attempt gets '<ACTION>_DENIED'."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        _audit(cur, user_id, contract_id, f"{action}_DENIED", new={"code": code})
