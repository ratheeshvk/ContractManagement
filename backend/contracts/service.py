
"""service.py: business rules for US-01, US-04, US-05 and US-07.
No SQL, no HTTP. Every refused change is written to the audit trail.
"""

from typing import Optional
from uuid import UUID

import audit
from deps import CurrentUser
from errors import (
    BusinessRuleError,
    ConflictError,
    DomainError,
    ForbiddenError,
    NotFoundError,
)

from . import repository
from .models import ContractCreate


_EDITABLE = (
    "contract_kind",
    "supplier_id",
    "title",
    "contract_type",
    "value_usd",
    "value_ceiling_usd",
    "start_date",
    "end_date",
    "notice_days",
    "auto_renew",
)


def _deny(
    user: CurrentUser,
    action: str,
    error: DomainError,
    contract_id: Optional[UUID] = None,
    status: Optional[str] = None,
) -> DomainError:
    return audit.deny(
        user.user_id,
        action,
        error,
        contract_id,
        status,
    )


def _require_requester(
    user: CurrentUser,
    action: str,
    contract_id: Optional[UUID] = None,
) -> None:
    if user.role != "REQUESTER":
        raise _deny(
            user,
            action,
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                f"{user.role.title()} users cannot change contract requests",
            ),
            contract_id,
        )


def _prepare_fields(data: ContractCreate) -> dict:
    if not repository.supplier_is_active(data.supplier_id):
        raise BusinessRuleError(
            "SUPPLIER_NOT_FOUND",
            "Choose an active supplier",
        )

    return data.model_dump()


def _load_owned_draft(
    contract_id: UUID,
    user: CurrentUser,
    action: str,
) -> dict:
    """Shared by edit and delete: must exist, belong to caller and be a Draft."""

    _require_requester(user, action, contract_id)

    current = repository.find_contract(contract_id)

    if current is None:
        raise NotFoundError(
            "CONTRACT_NOT_FOUND",
            "Contract not found",
        )

    if current["owner_id"] != user.user_id:
        raise _deny(
            user,
            action,
            ForbiddenError(
                "NOT_OWNER",
                "Only the owner can change this contract",
            ),
            contract_id,
            current["status"],
        )

    if current["status"] != "DRAFT":
        raise _deny(
            user,
            action,
            ConflictError(
                "NOT_DRAFT",
                "Only a Draft contract can be changed",
            ),
            contract_id,
            current["status"],
        )

    return current


# ---------------------------------------------------------
# US-01: Contract operations
# ---------------------------------------------------------

def list_suppliers() -> list[dict]:
    return repository.get_active_suppliers()


def create_contract(data: ContractCreate, user: CurrentUser) -> dict:
    """Always a DRAFT, round 0, owned by the caller."""

    _require_requester(user, "CREATE")

    return repository.add_contract(
        _prepare_fields(data),
        owner_id=user.user_id,
    )


def update_contract(
    contract_id: UUID,
    data: ContractCreate,
    user: CurrentUser,
) -> dict:
    current = _load_owned_draft(contract_id, user, "EDIT")

    fields = _prepare_fields(data)

    changes = {
        key: {
            "from": current[key],
            "to": fields[key],
        }
        for key in _EDITABLE
        if current[key] != fields[key]
    }

    updated = repository.update_draft_contract(
        contract_id,
        fields,
        user.user_id,
        changes,
    )

    if updated is None:
        raise _deny(
            user,
            "EDIT",
            ConflictError(
                "NOT_DRAFT",
                "Only a Draft contract can be changed",
            ),
            contract_id,
            current["status"],
        )

    return updated


def delete_contract(contract_id: UUID, user: CurrentUser) -> None:
    current = _load_owned_draft(contract_id, user, "DELETE")

    if current["round"] != 0:
        raise _deny(
            user,
            "DELETE",
            ConflictError(
                "ALREADY_SUBMITTED",
                "A contract that was submitted cannot be deleted",
            ),
            contract_id,
            current["status"],
        )

    if not repository.delete_draft_contract(
        contract_id,
        user.user_id,
        current["contract_number"],
    ):
        raise _deny(
            user,
            "DELETE",
            ConflictError(
                "NOT_DRAFT",
                "Only a never-submitted Draft can be deleted",
            ),
            contract_id,
            current["status"],
        )


# ---------------------------------------------------------
# US-04 and US-05: Procurement, Legal and Finance approvals
# ---------------------------------------------------------

def list_pending_approvals(user: CurrentUser) -> list[dict]:
    """Return pending approvals for the logged-in user's review role."""

    if user.role == "PROCUREMENT":
        return repository.list_pending_approvals(user.user_id)

    if user.role in ("LEGAL", "FINANCE"):
        return repository.list_pending_review_approvals(
            user.user_id,
            user.role,
        )

    raise _deny(
        user,
        "VIEW_PENDING_APPROVALS",
        ForbiddenError(
            "ROLE_NOT_ALLOWED",
            "Only Procurement, Legal, and Finance users can view pending approvals",
        ),
    )


def _check_review_result(
    result: Optional[dict],
    user: CurrentUser,
    action: str,
    contract_id: UUID,
) -> dict:
    """Translate repository results into audited authorization/conflict errors."""

    if result == {"error": "WRONG_APPROVAL_STEP"}:
        raise _deny(
            user,
            action,
            ForbiddenError(
                "WRONG_APPROVAL_STEP",
                "You cannot act on another review role's approval step",
            ),
            contract_id,
        )

    if result == {"error": "INVALID_STATUS"}:
        raise _deny(
            user,
            action,
            ConflictError(
                "INVALID_STATUS",
                "A Rejected contract cannot be approved",
            ),
            contract_id,
            "REJECTED",
        )

    if result is None:
        raise _deny(
            user,
            action,
            ConflictError(
                "INVALID_APPROVAL",
                "No pending approval exists for your review step on this contract",
            ),
            contract_id,
        )

    return result


def approve_contract(contract_id: UUID, user: CurrentUser) -> dict:
    """Approve a contract at the user's assigned review stage."""

    if user.role == "PROCUREMENT":
        result = repository.decide_procurement_approval(
            contract_id,
            user.user_id,
            "APPROVED",
        )

    elif user.role in ("LEGAL", "FINANCE"):
        result = repository.decide_review_approval(
            contract_id,
            user.user_id,
            user.role,
            "APPROVED",
        )

    else:
        raise _deny(
            user,
            "APPROVE",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Procurement, Legal, and Finance users can approve contracts",
            ),
            contract_id,
        )

    return _check_review_result(
        result,
        user,
        "APPROVE",
        contract_id,
    )


def reject_contract(
    contract_id: UUID,
    comment: str,
    user: CurrentUser,
) -> dict:
    """Reject a contract with a mandatory comment."""

    if user.role not in ("PROCUREMENT", "LEGAL", "FINANCE"):
        raise _deny(
            user,
            "REJECT",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Procurement, Legal, and Finance users can reject contracts",
            ),
            contract_id,
        )

    if not comment or not comment.strip():
        raise _deny(
            user,
            "REJECT",
            BusinessRuleError(
                "COMMENT_REQUIRED",
                "A rejection comment is required",
            ),
            contract_id,
        )

    if user.role == "PROCUREMENT":
        result = repository.decide_procurement_approval(
            contract_id,
            user.user_id,
            "REJECTED",
            comment.strip(),
        )
    else:
        result = repository.decide_review_approval(
            contract_id,
            user.user_id,
            user.role,
            "REJECTED",
            comment.strip(),
        )

    return _check_review_result(
        result,
        user,
        "REJECT",
        contract_id,
    )


# ---------------------------------------------------------
# US-07: Contract execution
# ---------------------------------------------------------

def execute_contract(contract_id: UUID, user: CurrentUser) -> dict:
    """Procurement marks an Approved contract Executed; it becomes Active."""

    if user.role != "PROCUREMENT":
        raise _deny(
            user,
            "EXECUTE",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Procurement can mark a contract Executed",
            ),
            contract_id,
        )

    current = repository.find_contract(contract_id)

    if current is None:
        raise NotFoundError(
            "CONTRACT_NOT_FOUND",
            "Contract not found",
        )

    if current["status"] != "APPROVED":
        raise _deny(
            user,
            "EXECUTE",
            ConflictError(
                "NOT_APPROVED",
                "Only an Approved contract can be marked Executed",
            ),
            contract_id,
            current["status"],
        )

    executed = repository.mark_contract_executed(
        contract_id,
        user.user_id,
    )

    if executed is None:
        raise _deny(
            user,
            "EXECUTE",
            ConflictError(
                "NOT_APPROVED",
                "Only an Approved contract can be marked Executed",
            ),
            contract_id,
            current["status"],
        )

    return executed

def revise_contract(contract_id: UUID, user: CurrentUser) -> dict:
    """US-06: Allow the owner to revise a rejected contract."""
    if user.role != "REQUESTER":
        raise _deny(
            user,
            "REVISE",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Requesters can revise contracts",
            ),
            contract_id,
        )

    current = repository.find_contract(contract_id)

    if current is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")

    if current["owner_id"] != user.user_id:
        raise _deny(
            user,
            "REVISE",
            ForbiddenError(
                "NOT_OWNER",
                "Only the contract owner can revise this contract",
            ),
            contract_id,
            current["status"],
        )

    if current["status"] != "REJECTED":
        raise _deny(
            user,
            "REVISE",
            ConflictError(
                "INVALID_STATUS",
                "Only a Rejected contract can be revised",
            ),
            contract_id,
            current["status"],
        )

    revised = repository.revise_rejected_contract(contract_id, user.user_id)

    if revised is None:
        raise _deny(
            user,
            "REVISE",
            ConflictError(
                "INVALID_STATUS",
                "The contract status changed; refresh and try again",
            ),
            contract_id,
            current["status"],
        )

    return revised