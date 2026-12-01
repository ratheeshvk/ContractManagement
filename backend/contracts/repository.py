
"""repository.py: the only place that knows SQL.
Uses parameterized queries (%s) and the team's database.get_connection().
One connection = one transaction, so contract changes, notifications
and audit records are saved together.
"""

from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection
from repository import write_audit


_CONTRACT_SELECT = """
    SELECT c.id, c.contract_number, c.contract_kind, c.status, c.round, c.supplier_id,
           c.title, c.contract_type, c.value_usd, c.value_ceiling_usd,
           c.start_date, c.end_date, c.notice_days, c.auto_renew, c.owner_id,
           json_build_object('id', u.id, 'name', u.name) AS owner,
           c.executed_at, c.created_at, c.updated_at
    FROM contracts c
    JOIN users u ON u.id = c.owner_id
"""


# ============================================================
# US-01: Supplier and contract operations
# ============================================================

def get_active_suppliers() -> list[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT id, name, category
            FROM suppliers
            WHERE status = 'ACTIVE'
            ORDER BY name
            """
        )
        return cur.fetchall()


def supplier_is_active(supplier_id: UUID) -> bool:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT 1
            FROM suppliers
            WHERE id = %s AND status = 'ACTIVE'
            """,
            (supplier_id,),
        )
        return cur.fetchone() is not None


def find_contract(contract_id: UUID) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            _CONTRACT_SELECT + " WHERE c.id = %s",
            (contract_id,),
        )
        return cur.fetchone()


def add_contract(fields: dict, owner_id: UUID) -> dict:
    """Insert a DRAFT contract and its CREATE audit record."""

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            INSERT INTO contracts (
                contract_kind, supplier_id, owner_id, title, contract_type,
                value_usd, value_ceiling_usd, start_date, end_date,
                notice_days, auto_renew, status, round
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'DRAFT', 0)
            RETURNING id, contract_number
            """,
            (
                fields["contract_kind"],
                fields["supplier_id"],
                owner_id,
                fields["title"],
                fields["contract_type"],
                fields["value_usd"],
                fields["value_ceiling_usd"],
                fields["start_date"],
                fields["end_date"],
                fields["notice_days"],
                fields["auto_renew"],
            ),
        )

        created = cur.fetchone()

        write_audit(
            cur,
            owner_id,
            created["id"],
            "CREATE",
            None,
            "DRAFT",
            detail={
                "contract_number": created["contract_number"],
                "fields": fields,
            },
        )

        cur.execute(
            _CONTRACT_SELECT + " WHERE c.id = %s",
            (created["id"],),
        )
        return cur.fetchone()


def update_draft_contract(
    contract_id: UUID,
    fields: dict,
    user_id: UUID,
    changes: dict,
) -> Optional[dict]:
    """Update a contract only while it remains in DRAFT status."""

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE contracts
            SET contract_kind = %s,
                supplier_id = %s,
                title = %s,
                contract_type = %s,
                value_usd = %s,
                value_ceiling_usd = %s,
                start_date = %s,
                end_date = %s,
                notice_days = %s,
                auto_renew = %s,
                updated_at = now()
            WHERE id = %s AND status = 'DRAFT'
            """,
            (
                fields["contract_kind"],
                fields["supplier_id"],
                fields["title"],
                fields["contract_type"],
                fields["value_usd"],
                fields["value_ceiling_usd"],
                fields["start_date"],
                fields["end_date"],
                fields["notice_days"],
                fields["auto_renew"],
                contract_id,
            ),
        )

        if cur.rowcount == 0:
            return None

        write_audit(
            cur,
            user_id,
            contract_id,
            "EDIT",
            "DRAFT",
            "DRAFT",
            detail={"changes": changes},
        )

        cur.execute(
            _CONTRACT_SELECT + " WHERE c.id = %s",
            (contract_id,),
        )
        return cur.fetchone()


def delete_draft_contract(
    contract_id: UUID,
    user_id: UUID,
    contract_number: str,
) -> bool:
    """Delete a never-submitted Draft and its documents."""

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            "DELETE FROM contract_documents WHERE contract_id = %s",
            (contract_id,),
        )

        cur.execute(
            """
            DELETE FROM contracts
            WHERE id = %s AND status = 'DRAFT' AND round = 0
            """,
            (contract_id,),
        )

        if cur.rowcount == 0:
            conn.rollback()
            return False

        write_audit(
            cur,
            user_id,
            contract_id,
            "DELETE",
            "DRAFT",
            None,
            detail={"contract_number": contract_number},
        )

        return True



# ============================================================
# US-04: Procurement approval operations
# ============================================================

def list_pending_approvals(user_id: UUID) -> list[dict]:
    """Return pending current-round Procurement approvals available to this user."""

    query = """
        SELECT
            a.id,
            a.contract_id,
            c.contract_number,
            c.title,
            s.name AS supplier_name,
            a.round,
            a.step,
            a.decision,
            a.created_at
        FROM approvals a
        JOIN contracts c ON c.id = a.contract_id
        JOIN suppliers s ON s.id = c.supplier_id
        WHERE a.decision = 'PENDING'
          AND a.round = c.round
          AND a.step = 'PROCUREMENT'
          AND a.approver_role = 'PROCUREMENT'
          AND c.status = 'PROCUREMENT_REVIEW'
          AND (a.assigned_to = %s OR a.assigned_to IS NULL)
        ORDER BY a.created_at ASC
    """

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(query, (user_id,))
        return cur.fetchall()


def decide_procurement_approval(
    contract_id: UUID,
    user_id: UUID,
    decision: str,
    comment: Optional[str] = None,
) -> Optional[dict]:
    """
    Record Procurement's approval or rejection.

    The contract update, approval update, next approval creation,
    notifications and audit record share one transaction.
    """

    if decision not in ("APPROVED", "REJECTED"):
        raise ValueError("Invalid approval decision")

    if decision == "REJECTED" and not (comment or "").strip():
        raise ValueError("A rejection comment is required")

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:

        # Lock the contract to prevent concurrent decisions.
        cur.execute(
            """
            SELECT
                id,
                status,
                round,
                contract_kind,
                parent_contract_id,
                changes_legal_terms,
                owner_id,
                contract_number
            FROM contracts
            WHERE id = %s
            FOR UPDATE
            """,
            (contract_id,),
        )

        contract = cur.fetchone()

        if contract is None:
            return None

        if contract["status"] == "REJECTED":
            return {"error": "INVALID_STATUS"}

        if contract["status"] != "PROCUREMENT_REVIEW":
            return None

        # Find and lock the pending Procurement approval.
        cur.execute(
            """
            SELECT id
            FROM approvals
            WHERE contract_id = %s
              AND round = %s
              AND step = 'PROCUREMENT'
              AND decision = 'PENDING'
              AND approver_role = 'PROCUREMENT'
              AND (assigned_to = %s OR assigned_to IS NULL)
            FOR UPDATE
            """,
            (contract_id, contract["round"], user_id),
        )

        approval = cur.fetchone()

        if approval is None:
            return None

        new_status = (
            "REJECTED"
            if decision == "REJECTED"
            else "LEGAL_FINANCE_REVIEW"
        )

        # Record Procurement's decision.
        cur.execute(
            """
            UPDATE approvals
            SET decision = %s,
                comment = %s,
                decided_by = %s,
                decided_at = now()
            WHERE id = %s
            """,
            (
                decision,
                comment,
                user_id,
                approval["id"],
            ),
        )

        # Update contract status.
        cur.execute(
            """
            UPDATE contracts
            SET status = %s,
                updated_at = now()
            WHERE id = %s
            """,
            (new_status, contract_id),
        )

        # Determine the next approval steps.
        steps = []

        if decision == "APPROVED":
            steps = ["LEGAL", "FINANCE"]

            # Child SOWs without legal-term changes need Finance only.
            if (
                contract["contract_kind"] == "CHILD"
                and not contract["changes_legal_terms"]
            ):
                steps = ["FINANCE"]

            # Create the next approval records.
            for step in steps:
                cur.execute(
                    """
                    INSERT INTO approvals (
                        contract_id,
                        round,
                        step,
                        approver_role,
                        decision
                    )
                    VALUES (%s, %s, %s, %s, 'PENDING')
                    """,
                    (
                        contract_id,
                        contract["round"],
                        step,
                        step,
                    ),
                )

            # Notify the requester about Procurement's approval.
            cur.execute(
                """
                INSERT INTO notifications (
                    user_id,
                    contract_id,
                    type,
                    message
                )
                VALUES (
                    %s,
                    %s,
                    'STEP_APPROVED',
                    %s
                )
                """,
                (
                    contract["owner_id"],
                    contract_id,
                    f"Procurement approved contract {contract['contract_number']}",
                ),
            )

            # Notify all users belonging to the next approval roles.
            for step in steps:
                cur.execute(
                    """
                    INSERT INTO notifications (
                        user_id,
                        contract_id,
                        type,
                        message
                    )
                    SELECT
                        id,
                        %s,
                        'STEP_ASSIGNED',
                        %s
                    FROM users
                    WHERE role = %s::user_role
                    """,
                    (
                        contract_id,
                        f"Contract {contract['contract_number']} is awaiting {step} review",
                        step,
                    ),
                )

        else:
            # Notify the requester about Procurement's rejection.
            cur.execute(
                """
                INSERT INTO notifications (
                    user_id,
                    contract_id,
                    type,
                    message
                )
                VALUES (
                    %s,
                    %s,
                    'STEP_REJECTED',
                    %s
                )
                """,
                (
                    contract["owner_id"],
                    contract_id,
                    (
                        f"Contract {contract['contract_number']} was rejected "
                        f"by Procurement. Reason: {comment}"
                    ),
                ),
            )

        # Save the audit record in the same transaction.
        action = "APPROVE" if decision == "APPROVED" else "REJECT"

        write_audit(
            cur,
            user_id,
            contract_id,
            action,
            "PROCUREMENT_REVIEW",
            new_status,
            detail={
                "step": "PROCUREMENT",
                "decision": decision,
                "comment": comment,
            },
        )

        return {
            "contract_id": contract_id,
            "status": new_status,
        }

def list_pending_review_approvals(user_id: UUID, role: str) -> list[dict]:
    """Return pending current-round Legal or Finance approvals for the user."""
    if role not in ("LEGAL", "FINANCE"):
        raise ValueError("Role must be LEGAL or FINANCE")

    query = """
        SELECT
            a.id,
            a.contract_id,
            c.contract_number,
            c.title,
            s.name AS supplier_name,
            a.round,
            a.step,
            a.decision,
            a.created_at
        FROM approvals a
        JOIN contracts c ON c.id = a.contract_id
        JOIN suppliers s ON s.id = c.supplier_id
        WHERE a.decision = 'PENDING'
          AND a.round = c.round
          AND a.step = %s::approval_step
          AND a.approver_role = %s::user_role
          AND c.status = 'LEGAL_FINANCE_REVIEW'
          AND (a.assigned_to = %s OR a.assigned_to IS NULL)
        ORDER BY a.created_at ASC
    """

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(query, (role, role, user_id))
        return cur.fetchall()

def decide_review_approval(
    contract_id: UUID,
    user_id: UUID,
    role: str,
    decision: str,
    comment: Optional[str] = None,
) -> Optional[dict]:
    """US-05: Record a Legal or Finance approval/rejection."""

    if role not in ("LEGAL", "FINANCE"):
        raise ValueError("Role must be LEGAL or FINANCE")

    if decision not in ("APPROVED", "REJECTED"):
        raise ValueError("Invalid approval decision")

    if decision == "REJECTED" and not (comment or "").strip():
        raise ValueError("A rejection comment is required")

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:

        # Lock the contract so simultaneous Legal/Finance decisions
        # are processed one at a time.
        cur.execute(
            """
            SELECT id, status, round, owner_id, contract_number
            FROM contracts
            WHERE id = %s
            FOR UPDATE
            """,
            (contract_id,),
        )
        contract = cur.fetchone()

        if contract is None:
            return None

        if contract["status"] == "REJECTED":
            return {"error": "INVALID_STATUS"}

        if contract["status"] != "LEGAL_FINANCE_REVIEW":
            return None

        # Lock this user's pending approval for their own review step.
        cur.execute(
            """
            SELECT id
            FROM approvals
            WHERE contract_id = %s
              AND round = %s
              AND step = %s::approval_step
              AND approver_role = %s::user_role
              AND decision = 'PENDING'
              AND (assigned_to = %s OR assigned_to IS NULL)
            FOR UPDATE
            """,
            (contract_id, contract["round"], role, role, user_id),
        )
        approval = cur.fetchone()

        if approval is None:
            # Check whether this reviewer already has an approval record.
            # If not, but the other review role has a pending step,
            # this is a cross-role access attempt.
            cur.execute(
                """
                SELECT
                    EXISTS (
                        SELECT 1
                        FROM approvals
                        WHERE contract_id = %s
                          AND round = %s
                          AND step = %s::approval_step
                          AND approver_role = %s::user_role
                    ) AS own_step_exists,
                    EXISTS (
                        SELECT 1
                        FROM approvals
                        WHERE contract_id = %s
                          AND round = %s
                          AND step IN ('LEGAL', 'FINANCE')
                          AND approver_role <> %s::user_role
                          AND decision = 'PENDING'
                    ) AS other_step_pending
                """,
                (
                    contract_id,
                    contract["round"],
                    role,
                    role,
                    contract_id,
                    contract["round"],
                    role,
                ),
            )
            access_check = cur.fetchone()

            if (
                not access_check["own_step_exists"]
                and access_check["other_step_pending"]
            ):
                return {"error": "WRONG_APPROVAL_STEP"}

            return None

        # Save this reviewer's decision.
        cur.execute(
            """
            UPDATE approvals
            SET decision = %s,
                comment = %s,
                decided_by = %s,
                decided_at = now()
            WHERE id = %s
            """,
            (decision, comment, user_id, approval["id"]),
        )

        if decision == "REJECTED":
            new_status = "REJECTED"
        else:
            # Check whether any required review step is still pending.
            cur.execute(
                """
                SELECT COUNT(*) AS pending_count
                FROM approvals
                WHERE contract_id = %s
                  AND round = %s
                  AND step IN ('LEGAL', 'FINANCE')
                  AND decision = 'PENDING'
                """,
                (contract_id, contract["round"]),
            )
            pending = cur.fetchone()

            new_status = (
                "APPROVED"
                if pending["pending_count"] == 0
                else "LEGAL_FINANCE_REVIEW"
            )

        # Update the contract status.
        cur.execute(
            """
            UPDATE contracts
            SET status = %s,
                updated_at = now()
            WHERE id = %s
            """,
            (new_status, contract_id),
        )

        # Notify the requester about this review decision.
        notification_type = (
            "STEP_APPROVED" if decision == "APPROVED" else "STEP_REJECTED"
        )

        if decision == "APPROVED":
            message = (
                f"{role.title()} approved contract "
                f"{contract['contract_number']}"
            )
        else:
            message = (
                f"Contract {contract['contract_number']} was rejected "
                f"by {role.title()}. Reason: {comment}"
            )

        cur.execute(
            """
            INSERT INTO notifications (
                user_id, contract_id, type, message
            )
            VALUES (%s, %s, %s::notification_type, %s)
            """,
            (
                contract["owner_id"],
                contract_id,
                notification_type,
                message,
            ),
        )

        # Once every required step is approved, notify Procurement.
        if new_status == "APPROVED":
            cur.execute(
                """
                INSERT INTO notifications (
                    user_id, contract_id, type, message
                )
                SELECT
                    id,
                    %s,
                    'READY_TO_EXECUTE',
                    %s
                FROM users
                WHERE role = 'PROCUREMENT'::user_role
                """,
                (
                    contract_id,
                    f"Contract {contract['contract_number']} is ready to execute",
                ),
            )

        # Save the audit record in the same transaction.
        action = "APPROVE" if decision == "APPROVED" else "REJECT"

        write_audit(
            cur,
            user_id,
            contract_id,
            action,
            "LEGAL_FINANCE_REVIEW",
            new_status,
            detail={
                "step": role,
                "decision": decision,
                "comment": comment,
            },
        )

        return {
            "contract_id": contract_id,
            "status": new_status,
        }


def mark_contract_executed(contract_id: UUID, user_id: UUID) -> Optional[dict]:
    """US-07: APPROVED -> ACTIVE with executed_at = now, plus its EXECUTE audit row.
    Updates only if the contract is STILL Approved. Returns None if nothing was updated."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE contracts
            SET status = 'ACTIVE', executed_at = now(), updated_at = now()
            WHERE id = %s AND status = 'APPROVED'
            RETURNING executed_at
            """,
            (contract_id,),
        )
        row = cur.fetchone()
        if row is None:
            return None
        write_audit(cur, user_id, contract_id, "EXECUTE", "APPROVED", "ACTIVE",
                    detail={"executed_at": row["executed_at"]})
        cur.execute(_CONTRACT_SELECT + " WHERE c.id = %s", (contract_id,))
        return cur.fetchone()

def revise_rejected_contract(contract_id: UUID, user_id: UUID) -> Optional[dict]:
    """US-06: Move an owned rejected contract back to Draft.
    Keep the existing approval history unchanged."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            UPDATE contracts
            SET status = 'DRAFT',
                updated_at = now()
            WHERE id = %s
              AND status = 'REJECTED'
            RETURNING id, contract_number, status, round
            """,
            (contract_id,),
        )
        revised = cur.fetchone()

        if revised is None:
            return None

        write_audit(
            cur,
            user_id,
            contract_id,
            "REVISE",
            "REJECTED",
            "DRAFT",
            detail={"round": revised["round"]},
        )

        return revised