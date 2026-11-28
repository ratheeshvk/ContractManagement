"""US-01 business rules with the repository mocked: role, owner, status, delete rules."""
from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest

import audit
from contracts import service
from contracts.models import ContractCreate
from deps import CurrentUser
from errors import BusinessRuleError, ConflictError, ForbiddenError, NotFoundError

OWNER = CurrentUser(user_id=uuid4(), role="REQUESTER", full_name="Arun Kumar")
OTHER_REQUESTER = CurrentUser(user_id=uuid4(), role="REQUESTER", full_name="Neha Patel")
LEGAL = CurrentUser(user_id=uuid4(), role="LEGAL", full_name="Ravi Kumar")
CONTRACT_ID = uuid4()
SUPPLIER_ID = uuid4()

DATA = ContractCreate(
    supplier_id=SUPPLIER_ID, title="Office supplies", contract_type="SUPPLY",
    value_usd=Decimal("18000"), start_date=date(2027, 1, 1), end_date=date(2027, 12, 31),
)


def contract(status="DRAFT", round=0, owner=OWNER):
    return {**DATA.model_dump(), "id": CONTRACT_ID, "contract_number": "NS-1100",
            "status": status, "round": round, "owner_id": owner.user_id}


@pytest.fixture
def repo(monkeypatch):
    calls = {"denied": [], "updated": [], "deleted": []}
    monkeypatch.setattr(service.repository, "supplier_is_active", lambda _id: True)
    monkeypatch.setattr(audit.repository, "record_denied",
                        lambda cid, uid, action, status, code, msg:
                        calls["denied"].append((action, code, status)))
    monkeypatch.setattr(service.repository, "add_contract",
                        lambda fields, owner_id: {**fields, "owner_id": owner_id, "status": "DRAFT"})
    monkeypatch.setattr(service.repository, "update_draft_contract",
                        lambda cid, fields, uid, changes:
                        calls["updated"].append(changes) or {**fields, "id": cid})
    monkeypatch.setattr(service.repository, "delete_draft_contract",
                        lambda cid, uid, number: calls["deleted"].append(cid) or True)
    calls["set_contract"] = lambda row: monkeypatch.setattr(
        service.repository, "find_contract", lambda _id: row)
    return calls


def test_create_is_a_draft_owned_by_the_caller(repo):
    created = service.create_contract(DATA, OWNER)
    assert created["status"] == "DRAFT"
    assert created["owner_id"] == OWNER.user_id


def test_create_by_non_requester_is_403_and_audited(repo):
    with pytest.raises(ForbiddenError):
        service.create_contract(DATA, LEGAL)
    assert repo["denied"] == [("CREATE", "ROLE_NOT_ALLOWED", None)]


def test_create_with_inactive_supplier_is_400(repo, monkeypatch):
    monkeypatch.setattr(service.repository, "supplier_is_active", lambda _id: False)
    with pytest.raises(BusinessRuleError):
        service.create_contract(DATA, OWNER)


def test_edit_draft_records_only_changed_fields(repo):
    repo["set_contract"](contract())
    service.update_contract(CONTRACT_ID, DATA.model_copy(update={"title": "New title"}), OWNER)
    assert repo["updated"] == [{"title": {"from": "Office supplies", "to": "New title"}}]


def test_edit_after_submit_is_409_and_audited(repo):
    repo["set_contract"](contract(status="PROCUREMENT_REVIEW", round=1))
    with pytest.raises(ConflictError):
        service.update_contract(CONTRACT_ID, DATA, OWNER)
    assert repo["denied"] == [("EDIT", "NOT_DRAFT", "PROCUREMENT_REVIEW")]


def test_edit_by_non_owner_is_403_and_audited(repo):
    repo["set_contract"](contract())
    with pytest.raises(ForbiddenError):
        service.update_contract(CONTRACT_ID, DATA, OTHER_REQUESTER)
    assert repo["denied"] == [("EDIT", "NOT_OWNER", "DRAFT")]


def test_edit_missing_contract_is_404(repo):
    repo["set_contract"](None)
    with pytest.raises(NotFoundError):
        service.update_contract(CONTRACT_ID, DATA, OWNER)


def test_delete_never_submitted_draft(repo):
    repo["set_contract"](contract())
    service.delete_contract(CONTRACT_ID, OWNER)
    assert repo["deleted"] == [CONTRACT_ID]


def test_delete_revised_draft_is_409(repo):
    repo["set_contract"](contract(status="DRAFT", round=1))
    with pytest.raises(ConflictError):
        service.delete_contract(CONTRACT_ID, OWNER)
    assert repo["denied"] == [("DELETE", "ALREADY_SUBMITTED", "DRAFT")]
    assert repo["deleted"] == []
