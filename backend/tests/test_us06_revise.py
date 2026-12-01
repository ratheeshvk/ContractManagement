
"""US-06 tests for revising rejected contracts and approval protection."""

import uuid

import pytest

import audit
from contracts import repository
from contracts import service
from deps import CurrentUser
from errors import ConflictError, ForbiddenError, NotFoundError


CONTRACT_ID = uuid.uuid4()

OWNER = CurrentUser(
    user_id=uuid.uuid4(),
    role="REQUESTER",
    full_name="Owner",
)

OTHER = CurrentUser(
    user_id=uuid.uuid4(),
    role="REQUESTER",
    full_name="Other Requester",
)

PROCUREMENT = CurrentUser(
    user_id=uuid.uuid4(),
    role="PROCUREMENT",
    full_name="Procurement User",
)

LEGAL = CurrentUser(
    user_id=uuid.uuid4(),
    role="LEGAL",
    full_name="Legal User",
)


@pytest.fixture
def fakes(monkeypatch):
    state = {
        "contract": {
            "id": CONTRACT_ID,
            "contract_number": "NS-9001",
            "owner_id": OWNER.user_id,
            "status": "REJECTED",
            "round": 1,
        },
        "revised": [],
        "denied": [],
    }

    def fake_find_contract(contract_id):
        return state["contract"]

    def fake_revise(contract_id, user_id):
        state["revised"].append((contract_id, user_id))
        state["contract"]["status"] = "DRAFT"
        return {
            "id": contract_id,
            "contract_number": "NS-9001",
            "status": "DRAFT",
            "round": 1,
        }

    def fake_deny(actor_id, action, error, contract_id=None, status=None):
        state["denied"].append((action, error.code, status))
        return error

    monkeypatch.setattr(repository, "find_contract", fake_find_contract)
    monkeypatch.setattr(repository, "revise_rejected_contract", fake_revise)
    monkeypatch.setattr(audit, "deny", fake_deny)

    return state


def test_owner_can_revise_rejected_contract(fakes):
    result = service.revise_contract(CONTRACT_ID, OWNER)

    assert result["status"] == "DRAFT"
    assert result["round"] == 1
    assert fakes["revised"] == [(CONTRACT_ID, OWNER.user_id)]
    assert fakes["denied"] == []


def test_non_owner_cannot_revise_rejected_contract(fakes):
    with pytest.raises(ForbiddenError) as exc:
        service.revise_contract(CONTRACT_ID, OTHER)

    assert exc.value.code == "NOT_OWNER"
    assert fakes["revised"] == []
    assert fakes["denied"][0][0:2] == ("REVISE", "NOT_OWNER")


def test_cannot_revise_contract_that_is_not_rejected(fakes):
    fakes["contract"]["status"] = "DRAFT"

    with pytest.raises(ConflictError) as exc:
        service.revise_contract(CONTRACT_ID, OWNER)

    assert exc.value.code == "INVALID_STATUS"
    assert fakes["revised"] == []


def test_missing_contract_cannot_be_revised(fakes):
    fakes["contract"] = None

    with pytest.raises(NotFoundError) as exc:
        service.revise_contract(CONTRACT_ID, OWNER)

    assert exc.value.code == "CONTRACT_NOT_FOUND"


def test_non_requester_cannot_revise_contract(fakes):
    with pytest.raises(ForbiddenError) as exc:
        service.revise_contract(CONTRACT_ID, PROCUREMENT)

    assert exc.value.code == "ROLE_NOT_ALLOWED"
    assert fakes["revised"] == []


def test_approving_rejected_contract_returns_invalid_status(monkeypatch):
    calls = {"denied": []}

    def fake_deny(actor_id, action, error, contract_id=None, status=None):
        calls["denied"].append((action, error.code, status))
        return error

    monkeypatch.setattr(audit, "deny", fake_deny)
    monkeypatch.setattr(
        service.repository,
        "decide_procurement_approval",
        lambda *args, **kwargs: {"error": "INVALID_STATUS"},
    )

    with pytest.raises(ConflictError) as exc:
        service.approve_contract(CONTRACT_ID, PROCUREMENT)

    assert exc.value.code == "INVALID_STATUS"
    assert calls["denied"] == [
        ("APPROVE", "INVALID_STATUS", "REJECTED")
    ]


def test_legal_finance_approval_of_rejected_contract_returns_invalid_status(
    monkeypatch,
):
    calls = {"denied": []}

    def fake_deny(actor_id, action, error, contract_id=None, status=None):
        calls["denied"].append((action, error.code, status))
        return error

    monkeypatch.setattr(audit, "deny", fake_deny)
    monkeypatch.setattr(
        service.repository,
        "decide_review_approval",
        lambda *args, **kwargs: {"error": "INVALID_STATUS"},
    )

    with pytest.raises(ConflictError) as exc:
        service.approve_contract(CONTRACT_ID, LEGAL)

    assert exc.value.code == "INVALID_STATUS"
    assert calls["denied"] == [
        ("APPROVE", "INVALID_STATUS", "REJECTED")
    ]
