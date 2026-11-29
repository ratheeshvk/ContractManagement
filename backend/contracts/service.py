"""service.py: business rules for US-01. No SQL, no HTTP.
Every refused change is written to the audit trail before the error is raised."""
from typing import Optional
from uuid import UUID

import audit
from deps import CurrentUser
from errors import BusinessRuleError, ConflictError, DomainError, ForbiddenError, NotFoundError

from . import repository
from .models import ContractCreate

_EDITABLE = ("contract_kind", "supplier_id", "title", "contract_type", "value_usd",
             "value_ceiling_usd", "start_date", "end_date", "notice_days", "auto_renew")


def _deny(user: CurrentUser, action: str, error: DomainError,
          contract_id: Optional[UUID] = None, status: Optional[str] = None) -> DomainError:
    return audit.deny(user.user_id, action, error, contract_id, status)


def _require_requester(user: CurrentUser, action: str, contract_id: Optional[UUID] = None) -> None:
    if user.role != "REQUESTER":
        raise _deny(user, action, ForbiddenError(
            "ROLE_NOT_ALLOWED", f"{user.role.title()} users cannot change contract requests"),
            contract_id)


def _prepare_fields(data: ContractCreate) -> dict:
    if not repository.supplier_is_active(data.supplier_id):
        raise BusinessRuleError("SUPPLIER_NOT_FOUND", "Choose an active supplier")
    return data.model_dump()


def _load_owned_draft(contract_id: UUID, user: CurrentUser, action: str) -> dict:
    """Shared by edit and delete: must exist, belong to the caller and still be a Draft."""
    _require_requester(user, action, contract_id)
    current = repository.find_contract(contract_id)
    if current is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    if current["owner_id"] != user.user_id:
        raise _deny(user, action, ForbiddenError(
            "NOT_OWNER", "Only the owner can change this contract"), contract_id, current["status"])
    if current["status"] != "DRAFT":
        raise _deny(user, action, ConflictError(
            "NOT_DRAFT", "Only a Draft contract can be changed"), contract_id, current["status"])
    return current


def list_suppliers() -> list[dict]:
    return repository.get_active_suppliers()


def create_contract(data: ContractCreate, user: CurrentUser) -> dict:
    """Always a DRAFT, round 0, owned by the caller."""
    _require_requester(user, "CREATE")
    return repository.add_contract(_prepare_fields(data), owner_id=user.user_id)


def update_contract(contract_id: UUID, data: ContractCreate, user: CurrentUser) -> dict:
    current = _load_owned_draft(contract_id, user, "EDIT")
    fields = _prepare_fields(data)
    changes = {k: {"from": current[k], "to": fields[k]} for k in _EDITABLE if current[k] != fields[k]}

    updated = repository.update_draft_contract(contract_id, fields, user.user_id, changes)
    if updated is None:  # submitted by someone between our read and our write
        raise _deny(user, "EDIT", ConflictError(
            "NOT_DRAFT", "Only a Draft contract can be changed"), contract_id, current["status"])
    return updated


def delete_contract(contract_id: UUID, user: CurrentUser) -> None:
    current = _load_owned_draft(contract_id, user, "DELETE")
    if current["round"] != 0:
        raise _deny(user, "DELETE", ConflictError(
            "ALREADY_SUBMITTED", "A contract that was submitted cannot be deleted"),
            contract_id, current["status"])
    if not repository.delete_draft_contract(contract_id, user.user_id, current["contract_number"]):
        raise _deny(user, "DELETE", ConflictError(
            "NOT_DRAFT", "Only a never-submitted Draft can be deleted"), contract_id, current["status"])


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