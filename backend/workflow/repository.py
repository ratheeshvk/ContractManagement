"""repository.py: SQL for submitting a contract (US-03). Parameterized (%s), never string-built.
The status change, the new approval step, the notifications and the audit row are saved
together in one transaction, or not at all."""
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection
from notifications.events import notify_assignment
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
            RETURNING id, assigned_to, approver_role
            """,
            (contract_id, submitted["round"]),
        )
        approval = cur.fetchone()
        approval_id = approval["id"]
        message = f'{submitted["contract_number"]} "{submitted["title"]}" is waiting for Procurement review'
        notified = notify_assignment(
            cur, contract_id, approval["approver_role"], approval["assigned_to"], message
        )

        write_audit(cur, user_id, contract_id, "SUBMIT", "DRAFT", "PROCUREMENT_REVIEW",
                    detail={"round": submitted["round"], "approval_id": approval_id,
                            "notified": notified})
        return {"round": submitted["round"], "approval_id": approval_id}
