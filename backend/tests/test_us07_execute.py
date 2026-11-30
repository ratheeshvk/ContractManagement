"""US-07 mark an Approved contract Executed, with the repository mocked: no database needed."""
from uuid import uuid4

import pytest

import audit
import repository
from auth import tokens
from contracts import service
from deps import CurrentUser
from errors import ConflictError, ForbiddenError, NotFoundError

PROCUREMENT = CurrentUser(user_id=uuid4(), role="PROCUREMENT", full_name="Dana Lee")
LEGAL = CurrentUser(user_id=uuid4(), role="LEGAL", full_name="Ravi Kumar")
CONTRACT_ID = uuid4()


def contract(status="APPROVED"):
    return {"id": CONTRACT_ID, "contract_number": "NS-1004", "status": status, "round": 1}


@pytest.fixture
def repo(monkeypatch):
    calls = {"denied": [], "executed": []}
    monkeypatch.setattr(audit.repository, "record_denied",
                        lambda cid, uid, action, status, code, msg:
                        calls["denied"].append((action, code, status)))
    monkeypatch.setattr(service.repository, "mark_contract_executed",
                        lambda cid, uid: calls["executed"].append((cid, uid))
                        or {**contract(), "status": "ACTIVE", "executed_at": "2026-11-29T10:00:00Z"})
    calls["set_contract"] = lambda row: monkeypatch.setattr(
        service.repository, "find_contract", lambda _id: row)
    return calls


def test_execute_approved_contract_makes_it_active(repo):
    repo["set_contract"](contract("APPROVED"))
    result = service.execute_contract(CONTRACT_ID, PROCUREMENT)
    assert result["status"] == "ACTIVE"
    assert result["executed_at"] is not None
    assert repo["executed"] == [(CONTRACT_ID, PROCUREMENT.user_id)]
    assert repo["denied"] == []


@pytest.mark.parametrize("status", ["DRAFT", "PROCUREMENT_REVIEW", "LEGAL_FINANCE_REVIEW",
                                    "ACTIVE", "REJECTED"])
def test_execute_when_not_approved_is_409_and_audited(repo, status):
    repo["set_contract"](contract(status))
    with pytest.raises(ConflictError) as err:
        service.execute_contract(CONTRACT_ID, PROCUREMENT)
    assert err.value.code == "NOT_APPROVED"
    assert repo["denied"] == [("EXECUTE", "NOT_APPROVED", status)]
    assert repo["executed"] == []


def test_execute_by_legal_is_403_and_audited(repo):
    repo["set_contract"](contract("APPROVED"))
    with pytest.raises(ForbiddenError):
        service.execute_contract(CONTRACT_ID, LEGAL)
    assert repo["denied"] == [("EXECUTE", "ROLE_NOT_ALLOWED", None)]
    assert repo["executed"] == []


def test_execute_missing_contract_is_404(repo):
    repo["set_contract"](None)
    with pytest.raises(NotFoundError):
        service.execute_contract(CONTRACT_ID, PROCUREMENT)


def test_execute_changed_meanwhile_is_409(repo, monkeypatch):
    repo["set_contract"](contract("APPROVED"))
    monkeypatch.setattr(service.repository, "mark_contract_executed", lambda cid, uid: None)
    with pytest.raises(ConflictError):
        service.execute_contract(CONTRACT_ID, PROCUREMENT)
    assert repo["denied"] == [("EXECUTE", "NOT_APPROVED", "APPROVED")]


# The real endpoint, end to end through the router (repository still mocked).
def test_execute_endpoint_refuses_legal_with_403(client, monkeypatch):
    legal = {"id": LEGAL.user_id, "name": LEGAL.full_name, "email": "legal@northstar.test",
             "role": "LEGAL"}
    denied = []
    monkeypatch.setattr(repository, "get_user", lambda uid: legal if uid == legal["id"] else None)
    monkeypatch.setattr(repository, "record_denied",
                        lambda cid, uid, action, status, code, msg: denied.append((cid, action, code)))
    r = client.post(f"/api/contracts/{CONTRACT_ID}/execute",
                    headers={"Authorization": f"Bearer {tokens.issue(legal['id'], 'LEGAL')}"})
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "ROLE_NOT_ALLOWED"
    assert denied == [(CONTRACT_ID, "EXECUTE", "ROLE_NOT_ALLOWED")]