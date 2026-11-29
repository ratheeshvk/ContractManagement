"""service.py: US-08 rules for the tracker and the contract list. No SQL, no HTTP.
- With (holders): the PENDING approval rows of the contract's current round.
- Waiting days: whole days since the oldest of those rows was created.
- Visibility: a Requester sees contracts they own and the children of masters they own;
  every other role sees all contracts. A contract the caller may not see is a 404."""
from collections import defaultdict
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from deps import CurrentUser
from errors import NotFoundError

from . import repository


def sees_all(user: CurrentUser) -> bool:
    return user.role != "REQUESTER"


def holders(current_round: list[dict]) -> list[dict]:
    return [{"step": a["step"], "role": a["role"], "user": a["assigned_to"]}
            for a in current_round if a["decision"] == "PENDING"]


def waiting_days(current_round: list[dict], now: Optional[datetime] = None) -> Optional[int]:
    pending = [a["created_at"] for a in current_round if a["decision"] == "PENDING"]
    if not pending:
        return None
    now = now or datetime.now(timezone.utc)
    return (now - min(pending)).days


def _step(a: dict) -> dict:
    return {"round": a["round"], "step": a["step"], "decision": a["decision"],
            "by": a["decided_by"], "at": a["decided_at"], "comment": a["comment"]}


def _split_rounds(contract: dict, approvals: list[dict]) -> tuple[list[dict], list[dict]]:
    current = [a for a in approvals if a["round"] == contract["round"]]
    earlier = [a for a in approvals if a["round"] < contract["round"]]
    return current, earlier


def _load(contract_id: UUID, user: CurrentUser) -> dict:
    contract = repository.find_visible_contract(contract_id, user.user_id, sees_all(user))
    if contract is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    return contract


def list_contracts(user: CurrentUser, status: Optional[str] = None, kind: Optional[str] = None,
                   limit: int = 50, offset: int = 0) -> list[dict]:
    """One page of the list; approvals are loaded only for the contracts on that page."""
    contracts = repository.list_contracts(user.user_id, sees_all(user), status, kind,
                                          limit, offset)
    by_contract = defaultdict(list)
    for a in repository.approvals_for([c["id"] for c in contracts]):
        by_contract[a["contract_id"]].append(a)

    rows = []
    for c in contracts:
        current, _ = _split_rounds(c, by_contract[c["id"]])
        rows.append({**c, "supplier": c["supplier"]["name"],
                     "holders": holders(current), "waiting_days": waiting_days(current)})
    return rows


def get_contract(contract_id: UUID, user: CurrentUser) -> dict:
    return _load(contract_id, user)


def get_tracker(contract_id: UUID, user: CurrentUser) -> dict:
    contract = _load(contract_id, user)
    current, earlier = _split_rounds(contract, repository.approvals_for([contract["id"]]))
    return {**contract,
            "holders": holders(current),
            "waiting_days": waiting_days(current),
            "approvals": [_step(a) for a in current],
            "history": [_step(a) for a in earlier]}