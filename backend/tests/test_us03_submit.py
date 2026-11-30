"""US-03 tests that need no database: the service rules, with the repositories replaced by fakes.
Run from backend/:  python -m pytest tests/test_us03_submit.py -q"""
import uuid
from datetime import date
from decimal import Decimal

import pytest

import audit
from contracts import repository as contract_repository
from contracts import service as contract_service
from contracts.models import ContractCreate
from deps import CurrentUser
from errors import BusinessRuleError, ConflictError, ForbiddenError, NotFoundError
from workflow import repository as workflow_repository
from workflow import service

CONTRACT_ID = uuid.uuid4()
OWNER = CurrentUser(user_id=uuid.uuid4(), role="REQUESTER", full_name="Owner", email="o@x.test")
OTHER = CurrentUser(user_id=uuid.uuid4(), role="REQUESTER", full_name="Other", email="r@x.test")
PROCUREMENT = CurrentUser(user_id=uuid.uuid4(), role="PROCUREMENT", full_name="Proc", email="p@x.test")


def _contract(status="DRAFT", owner=OWNER):
    return {"id": CONTRACT_ID, "owner_id": owner.user_id, "status": status, "round": 0,
            "contract_number": "NS-9001"}


@pytest.fixture
def fakes(monkeypatch):
    """Replace every database call and record what the service asked for."""
    state = {"contract": _contract(), "has_document": True, "submit_result": {"round": 1, "approval_id": 1},
             "denied": [], "submitted": []}

    monkeypatch.setattr(contract_repository, "find_contract", lambda cid: state["contract"])
    monkeypatch.setattr(workflow_repository, "has_current_document", lambda cid: state["has_document"])

    def fake_submit(cid, uid):
        state["submitted"].append((cid, uid))
        if state["submit_result"] is not None:
            state["contract"] = _contract("PROCUREMENT_REVIEW")
        return state["submit_result"]

    monkeypatch.setattr(workflow_repository, "submit_contract", fake_submit)

    def fake_deny(actor_id, action, error, contract_id=None, status=None):
        state["denied"].append((action, error.code))
        return error

    monkeypatch.setattr(audit, "deny", fake_deny)
    return state


def test_submit_moves_a_draft_to_procurement_review(fakes):
    result = service.submit_contract(CONTRACT_ID, OWNER)
    assert result["status"] == "PROCUREMENT_REVIEW"
    assert fakes["submitted"] == [(CONTRACT_ID, OWNER.user_id)]
    assert fakes["denied"] == []


def test_submit_without_a_document_is_refused_and_audited(fakes):
    fakes["has_document"] = False
    with pytest.raises(BusinessRuleError) as err:
        service.submit_contract(CONTRACT_ID, OWNER)
    assert err.value.code == "NO_DOCUMENT" and err.value.http_status == 400
    assert fakes["submitted"] == []
    assert fakes["denied"] == [("SUBMIT", "NO_DOCUMENT")]


def test_submit_by_someone_who_is_not_the_owner_is_refused(fakes):
    with pytest.raises(ForbiddenError) as err:
        service.submit_contract(CONTRACT_ID, OTHER)
    assert err.value.code == "NOT_OWNER"
    assert fakes["submitted"] == [] and fakes["denied"] == [("SUBMIT", "NOT_OWNER")]


def test_only_a_requester_can_submit(fakes):
    with pytest.raises(ForbiddenError) as err:
        service.submit_contract(CONTRACT_ID, PROCUREMENT)
    assert err.value.code == "ROLE_NOT_ALLOWED"
    assert fakes["submitted"] == []


@pytest.mark.parametrize("status", ["PROCUREMENT_REVIEW", "LEGAL_FINANCE_REVIEW", "APPROVED", "ACTIVE", "REJECTED"])
def test_a_contract_that_is_not_a_draft_cannot_be_submitted(fakes, status):
    fakes["contract"] = _contract(status)
    with pytest.raises(ConflictError) as err:
        service.submit_contract(CONTRACT_ID, OWNER)
    assert err.value.code == "NOT_DRAFT" and err.value.http_status == 409
    assert fakes["submitted"] == []


def test_a_missing_contract_returns_not_found(fakes):
    fakes["contract"] = None
    with pytest.raises(NotFoundError):
        service.submit_contract(CONTRACT_ID, OWNER)


def test_a_contract_changed_during_submit_is_refused(fakes):
    fakes["submit_result"] = None  # the guarded UPDATE found nothing to update
    with pytest.raises(ConflictError) as err:
        service.submit_contract(CONTRACT_ID, OWNER)
    assert err.value.code == "CONTRACT_CHANGED"
    assert fakes["denied"] == [("SUBMIT", "CONTRACT_CHANGED")]


def test_editing_is_blocked_after_submit(fakes):
    """US-03 third criterion: PUT after submit returns 409 (the rule already lives in US-01)."""
    fakes["contract"] = _contract("PROCUREMENT_REVIEW")
    update = ContractCreate(supplier_id=uuid.uuid4(), title="Changed", contract_type="SERVICE",
                            value_usd=Decimal("1000"), start_date=date(2027, 1, 1),
                            end_date=date(2027, 12, 31))
    with pytest.raises(ConflictError) as err:
        contract_service.update_contract(CONTRACT_ID, update, OWNER)
    assert err.value.code == "NOT_DRAFT" and err.value.http_status == 409
