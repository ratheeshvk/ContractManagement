"""US-08 tracker and contract list rules, with the repository mocked: no database needed."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest

from deps import CurrentUser
from errors import NotFoundError
from tracker import service

NOW = datetime.now(timezone.utc)
PROCUREMENT = CurrentUser(user_id=uuid4(), role="PROCUREMENT", full_name="Dana Lee")
REQUESTER = CurrentUser(user_id=uuid4(), role="REQUESTER", full_name="Arun Kumar")
CONTRACT_ID = uuid4()


def approval(step, decision="PENDING", round=1, days_ago=0, assigned_to=None,
             decided_by=None, comment=None):
    return {"contract_id": CONTRACT_ID, "round": round, "step": step, "role": step,
            "decision": decision, "comment": comment, "assigned_to": assigned_to,
            "decided_by": decided_by, "created_at": NOW - timedelta(days=days_ago),
            "decided_at": None if decision == "PENDING" else NOW}


def contract(status="LEGAL_FINANCE_REVIEW", round=1):
    return {"id": CONTRACT_ID, "contract_number": "NS-1003", "contract_kind": "STANDALONE",
            "title": "Cloud hosting", "status": status, "round": round,
            "supplier": {"id": uuid4(), "name": "Cobalt Cloud Hosting"},
            "owner": {"id": REQUESTER.user_id, "name": "Arun Kumar"}, "parent": None}


@pytest.fixture
def repo(monkeypatch):
    calls = {"seen": []}

    def find(cid, viewer, see_all):
        calls["seen"].append((viewer, see_all))
        return calls.get("contract")

    monkeypatch.setattr(service.repository, "find_visible_contract", find)
    monkeypatch.setattr(service.repository, "approvals_for", lambda ids: calls.get("approvals", []))
    monkeypatch.setattr(service.repository, "list_contracts",
                        lambda viewer, see_all, status, kind, limit, offset:
                        calls["seen"].append((viewer, see_all, status, kind, limit, offset))
                        or calls.get("contracts", []))
    return calls


def test_holders_are_the_pending_steps_with_person_or_role():
    rows = [approval("PROCUREMENT", "APPROVED", decided_by="Dana Lee"),
            approval("LEGAL", "APPROVED", decided_by="Ravi Kumar"),
            approval("FINANCE", assigned_to="Maria Chen")]
    assert service.holders(rows) == [{"step": "FINANCE", "role": "FINANCE", "user": "Maria Chen"}]
    assert service.holders([approval("LEGAL")]) == [{"step": "LEGAL", "role": "LEGAL", "user": None}]


def test_waiting_days_count_from_the_oldest_pending_step():
    rows = [approval("LEGAL", days_ago=2), approval("FINANCE", days_ago=5),
            approval("PROCUREMENT", "APPROVED", days_ago=9)]
    assert service.waiting_days(rows, now=NOW) == 5


def test_nothing_pending_means_no_holder_and_no_waiting():
    rows = [approval("PROCUREMENT", "APPROVED"), approval("LEGAL", "APPROVED")]
    assert service.holders(rows) == []
    assert service.waiting_days(rows, now=NOW) is None


def test_tracker_shows_each_step_with_decision_person_time_and_reason(repo):
    repo["contract"] = contract(status="REJECTED")
    repo["approvals"] = [
        approval("PROCUREMENT", "APPROVED", decided_by="Dana Lee"),
        approval("LEGAL", "REJECTED", decided_by="Ravi Kumar",
                 comment="Liability cap missing in section 9"),
        approval("FINANCE", "APPROVED", decided_by="Maria Chen"),
    ]
    tracker = service.get_tracker(CONTRACT_ID, PROCUREMENT)
    assert [(a["step"], a["decision"], a["by"]) for a in tracker["approvals"]] == [
        ("PROCUREMENT", "APPROVED", "Dana Lee"), ("LEGAL", "REJECTED", "Ravi Kumar"),
        ("FINANCE", "APPROVED", "Maria Chen")]
    assert tracker["approvals"][1]["comment"] == "Liability cap missing in section 9"
    assert tracker["approvals"][1]["at"] == NOW
    assert tracker["holders"] == [] and tracker["history"] == []


def test_tracker_keeps_earlier_rounds_in_history(repo):
    repo["contract"] = contract(status="PROCUREMENT_REVIEW", round=2)
    repo["approvals"] = [approval("PROCUREMENT", round=2, days_ago=1),
                         approval("LEGAL", "REJECTED", round=1, comment="Fix clause 4")]
    tracker = service.get_tracker(CONTRACT_ID, PROCUREMENT)
    assert [a["step"] for a in tracker["approvals"]] == ["PROCUREMENT"]
    assert [(a["round"], a["comment"]) for a in tracker["history"]] == [(1, "Fix clause 4")]
    assert tracker["holders"][0]["step"] == "PROCUREMENT"


def test_tracker_of_a_contract_the_caller_cannot_see_is_404(repo):
    repo["contract"] = None
    with pytest.raises(NotFoundError):
        service.get_tracker(CONTRACT_ID, REQUESTER)
    with pytest.raises(NotFoundError):
        service.get_contract(CONTRACT_ID, REQUESTER)


def test_requester_is_limited_to_own_contracts_other_roles_see_all(repo):
    repo["contract"] = contract()
    service.get_contract(CONTRACT_ID, REQUESTER)
    service.get_contract(CONTRACT_ID, PROCUREMENT)
    assert repo["seen"] == [(REQUESTER.user_id, False), (PROCUREMENT.user_id, True)]


def test_list_passes_the_filters_and_adds_holder_and_waiting_per_row(repo):
    repo["contracts"] = [contract()]
    repo["approvals"] = [approval("PROCUREMENT", "APPROVED"),
                         approval("FINANCE", days_ago=3, assigned_to="Maria Chen")]
    rows = service.list_contracts(PROCUREMENT, status="LEGAL_FINANCE_REVIEW", kind="STANDALONE")
    assert repo["seen"] == [(PROCUREMENT.user_id, True, "LEGAL_FINANCE_REVIEW", "STANDALONE", 50, 0)]
    assert rows[0]["supplier"] == "Cobalt Cloud Hosting"
    assert rows[0]["holders"] == [{"step": "FINANCE", "role": "FINANCE", "user": "Maria Chen"}]
    assert rows[0]["waiting_days"] == 3

def test_list_passes_the_page_size_and_offset(repo):
    service.list_contracts(PROCUREMENT, limit=10, offset=20)
    assert repo["seen"] == [(PROCUREMENT.user_id, True, None, None, 10, 20)]