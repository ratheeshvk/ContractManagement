
"""service.py: business rules for US-01 and US-04.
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
# US-04: Procurement approval workflow
# ---------------------------------------------------------

def list_pending_approvals(user: CurrentUser) -> list[dict]:
    """Return pending Procurement approvals for the logged-in user."""

    if user.role != "PROCUREMENT":
        raise _deny(
            user,
            "VIEW_PENDING_APPROVALS",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Procurement users can view Procurement pending approvals",
            ),
        )

    return repository.list_pending_approvals(user.user_id)


def approve_contract(contract_id: UUID, user: CurrentUser) -> dict:
    """Approve a contract at the Procurement review stage."""

    if user.role != "PROCUREMENT":
        raise _deny(
            user,
            "APPROVE",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Procurement can approve at this stage",
            ),
            contract_id,
        )

    result = repository.decide_procurement_approval(
        contract_id,
        user.user_id,
        "APPROVED",
    )

    if result is None:
        raise _deny(
            user,
            "APPROVE",
            ConflictError(
                "INVALID_APPROVAL",
                "No pending Procurement approval exists for this contract",
            ),
            contract_id,
        )

    return result


def reject_contract(
    contract_id: UUID,
    comment: str,
    user: CurrentUser,
) -> dict:
    """Reject a contract with a mandatory comment."""

    if user.role != "PROCUREMENT":
        raise _deny(
            user,
            "REJECT",
            ForbiddenError(
                "ROLE_NOT_ALLOWED",
                "Only Procurement can reject at this stage",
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

    result = repository.decide_procurement_approval(
        contract_id,
        user.user_id,
        "REJECTED",
        comment.strip(),
    )

    if result is None:
        raise _deny(
            user,
            "REJECT",
            ConflictError(
                "INVALID_APPROVAL",
                "No pending Procurement approval exists for this contract",
            ),
            contract_id,
        )

    return result



def execute_contract(contract_id: UUID, user: CurrentUser) -> dict:
    """US-07: Procurement marks an Approved contract Executed; it becomes Active."""
    if user.role != "PROCUREMENT":
        raise _deny(user, "EXECUTE", ForbiddenError(
            "ROLE_NOT_ALLOWED", "Only Procurement can mark a contract Executed"), contract_id)
    current = repository.find_contract(contract_id)
    if current is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    if current["status"] != "APPROVED":
        raise _deny(user, "EXECUTE", ConflictError(
            "NOT_APPROVED", "Only an Approved contract can be marked Executed"),
            contract_id, current["status"])

    executed = repository.mark_contract_executed(contract_id, user.user_id)
    if executed is None:  # changed by someone between our read and our write
        raise _deny(user, "EXECUTE", ConflictError(
            "NOT_APPROVED", "Only an Approved contract can be marked Executed"),
            contract_id, current["status"])
    return executed
