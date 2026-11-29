"""repository.py: SQL for submitting a contract (US-03). Parameterized (%s), never string-built.
The status change, the new approval step, the notifications and the audit row are saved
together in one transaction, or not at all."""
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection
from repository import write_audit


def has_current_document(contract_id: UUID) -> bool:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT 1 FROM contract_documents WHERE contract_id = %s AND is_current",
                    (contract_id,))
        return cur.fetchone() is not None


def submit_contract(contract_id: UUID, user_id: UUID) -> Optional[dict]:
    """DRAFT -> PROCUREMENT_REVIEW, round + 1, one PENDING Procurement approval, a STEP_ASSIGNED
    notification for every Procurement user and a SUBMIT audit row.
    Returns None if the contract is no longer a Draft with a current document (changed meanwhile)."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE contracts
            SET status = 'PROCUREMENT_REVIEW', round = round + 1, updated_at = now()
            WHERE id = %s AND status = 'DRAFT'
              AND EXISTS (SELECT 1 FROM contract_documents d
                          WHERE d.contract_id = contracts.id AND d.is_current)
            RETURNING round, contract_number, title
            """,
            (contract_id,),
        )
        submitted = cur.fetchone()
        if submitted is None:
            return None

        # A resubmitted contract (after a rejection) gets a fresh round; earlier rounds stay as history.
        cur.execute(
            """
            INSERT INTO approvals (contract_id, round, step, approver_role, decision)
            VALUES (%s, %s, 'PROCUREMENT', 'PROCUREMENT', 'PENDING')
            RETURNING id
            """,
            (contract_id, submitted["round"]),
        )
        approval_id = cur.fetchone()["id"]

        # No named assignee, so everyone in the Procurement role is told.
        cur.execute("SELECT id FROM users WHERE role = 'PROCUREMENT'")
        procurement_users = cur.fetchall()
        message = f'{submitted["contract_number"]} "{submitted["title"]}" is waiting for Procurement review'
        for approver in procurement_users:
            cur.execute(
                """
                INSERT INTO notifications (user_id, contract_id, type, message)
                VALUES (%s, %s, 'STEP_ASSIGNED', %s)
                """,
                (approver["id"], contract_id, message),
            )

        write_audit(cur, user_id, contract_id, "SUBMIT", "DRAFT", "PROCUREMENT_REVIEW",
                    detail={"round": submitted["round"], "approval_id": approval_id,
                            "notified": len(procurement_users)})
        return {"round": submitted["round"], "approval_id": approval_id}
