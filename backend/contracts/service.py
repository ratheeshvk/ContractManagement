"""service.py: business rules for US-01. No SQL, no HTTP."""
from datetime import date, timedelta
from typing import Optional

from errors import BusinessRuleError, ConflictError, ForbiddenError, NotFoundError

from . import repository
from .models import ContractCreate

_EDITABLE = ("contract_kind", "supplier_id", "title", "contract_type", "value_usd",
             "start_date", "end_date", "notice_days", "auto_renew")


def calculate_notice_deadline(end_date: date, notice_days: int) -> Optional[date]:
    return end_date - timedelta(days=notice_days) if notice_days else None


def _prepare_fields(data: ContractCreate) -> dict:
    if not repository.supplier_is_active(data.supplier_id):
        raise BusinessRuleError("SUPPLIER_NOT_FOUND", "Choose an active supplier")
    fields = data.model_dump()
    fields["notice_deadline"] = calculate_notice_deadline(data.end_date, data.notice_days)
    return fields


def _load_owned_contract(contract_id: int, user_id: int, action: str) -> dict:
    """Shared by edit and delete: must exist, belong to the caller and still be a Draft."""
    current = repository.find_contract(contract_id)
    if current is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    if current["owner_id"] != user_id:
        repository.record_denied(contract_id, user_id, action, "NOT_OWNER")
        raise ForbiddenError("NOT_OWNER", "Only the owner can change this contract")
    if current["status"] != "DRAFT":
        repository.record_denied(contract_id, user_id, action, "NOT_DRAFT")
        raise ConflictError("NOT_DRAFT", "Only a Draft contract can be changed")
    return current


def list_suppliers() -> list[dict]:
    return repository.get_active_suppliers()


def create_contract(data: ContractCreate, user_id: int) -> dict:
    """Always a DRAFT, round 0, owned by the caller."""
    return repository.add_contract(_prepare_fields(data), owner_id=user_id)


def update_contract(contract_id: int, data: ContractCreate, user_id: int) -> dict:
    current = _load_owned_contract(contract_id, user_id, "EDIT")
    fields = _prepare_fields(data)
    old_values = {k: current[k] for k in _EDITABLE if current[k] != fields[k]}

    updated = repository.update_draft_contract(contract_id, fields, user_id, old_values)
    if updated is None:  # submitted by someone between our read and our write
        raise ConflictError("NOT_DRAFT", "Only a Draft contract can be changed")
    return updated


def delete_contract(contract_id: int, user_id: int) -> None:
    current = _load_owned_contract(contract_id, user_id, "DELETE")
    if current["round"] != 0:
        repository.record_denied(contract_id, user_id, "DELETE", "ALREADY_SUBMITTED")
        raise ConflictError("ALREADY_SUBMITTED", "A contract that was submitted cannot be deleted")
    if not repository.delete_draft_contract(contract_id, user_id, current["contract_number"]):
        raise ConflictError("NOT_DRAFT", "Only a never-submitted Draft can be deleted")
