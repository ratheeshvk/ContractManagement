"""service.py: US-11 rules for reading the audit trail. No SQL, no HTTP.
- One contract's trail: its owner or an Auditor. Other Requesters get 404, as in the tracker,
  so they cannot learn which contracts exist; reviewers, who can see every contract, get 403.
  Both refusals are audited.
- Search across contracts: Auditor only (enforced by the router's role guard), one page at a time.
- Date filters are whole days in UTC, and `to` includes that day."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional
from uuid import UUID

import audit
from deps import CurrentUser
from errors import BusinessRuleError, ForbiddenError, NotFoundError

from . import repository

VIEW_ACTION = "VIEW_AUDIT"


def _start_of(day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=timezone.utc)


def contract_trail(contract_id: UUID, user: CurrentUser) -> list[dict]:
    contract = repository.find_contract_owner(contract_id)
    if contract is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    if user.role != "AUDITOR" and contract["owner_id"] != user.user_id:
        error = (NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
                 if user.role == "REQUESTER" else
                 ForbiddenError("NOT_OWNER_OR_AUDITOR",
                                "Only the contract owner or an Auditor can view its audit trail"))
        raise audit.deny(user.user_id, VIEW_ACTION, error, contract_id, contract["status"])
    return repository.entries_for_contract(contract_id)


def search(date_from: Optional[date] = None, date_to: Optional[date] = None,
           result: Optional[str] = None, contract_id: Optional[UUID] = None,
           limit: int = 50, offset: int = 0) -> list[dict]:
    if date_from and date_to and date_from > date_to:
        raise BusinessRuleError("INVALID_DATE_RANGE", "'from' must be on or before 'to'")
    since = _start_of(date_from) if date_from else None
    before = _start_of(date_to + timedelta(days=1)) if date_to else None
    return repository.search_entries(since, before, result, contract_id, limit, offset)
