"""service.py: business rules for submitting a contract (US-03). No SQL, no HTTP.
Every refused submission is written to the audit trail before the error is raised."""
from typing import Optional
from uuid import UUID

import audit
from contracts import repository as contract_repository
from deps import CurrentUser
from errors import ConflictError, DomainError, ForbiddenError, NotFoundError, BusinessRuleError

from . import repository


def _deny(user: CurrentUser, error: DomainError, contract_id: Optional[UUID] = None,
          status: Optional[str] = None) -> DomainError:
    return audit.deny(user.user_id, "SUBMIT", error, contract_id, status)


def submit_contract(contract_id: UUID, user: CurrentUser) -> dict:
    """The owner submits a Draft that has a current document: Procurement review starts.
    The same call resubmits a contract the Requester revised after a rejection (US-06)."""
    if user.role != "REQUESTER":
        raise _deny(user, ForbiddenError(
            "ROLE_NOT_ALLOWED", f"{user.role.title()} users cannot submit contracts"), contract_id)

    current = contract_repository.find_contract(contract_id)
    if current is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    if current["owner_id"] != user.user_id:
        raise _deny(user, ForbiddenError(
            "NOT_OWNER", "Only the owner can submit this contract"), contract_id, current["status"])
    if current["status"] != "DRAFT":
        raise _deny(user, ConflictError(
            "NOT_DRAFT", "Only a Draft contract can be submitted"), contract_id, current["status"])
    if not repository.has_current_document(contract_id):
        raise _deny(user, BusinessRuleError(
            "NO_DOCUMENT", "Upload a contract document before submitting"), contract_id, current["status"])

    if repository.submit_contract(contract_id, user.user_id) is None:
        # Someone changed the contract between our read and our write.
        raise _deny(user, ConflictError(
            "CONTRACT_CHANGED", "The contract changed while it was being submitted; refresh and try again"),
            contract_id, current["status"])
    return contract_repository.find_contract(contract_id)
