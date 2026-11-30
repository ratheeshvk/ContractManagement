
"""US-04 Procurement approval business rules with the repository mocked."""

from uuid import uuid4

import pytest

import audit
from contracts import service
from deps import CurrentUser
from errors import BusinessRuleError, ConflictError, ForbiddenError

PROCUREMENT = CurrentUser(
    user_id=uuid4(), role="PROCUREMENT", full_name="Procurement User"
)
LEGAL = CurrentUser(
    user_id=uuid4(), role="LEGAL", full_name="Legal User"
)
REQUESTER = CurrentUser(
    user_id=uuid4(), role="REQUESTER", full_name="Requester User"
)

CONTRACT_ID = uuid4()
PENDING = [{"approval_id": uuid4(), "contract_id": CONTRACT_ID}]


@pytest.fixture
def repo(monkeypatch):
    calls = {"denied": [], "pending": [], "decisions": []}

    monkeypatch.setattr(
        audit.repository,
        "record_denied",
        lambda cid, uid, action, status, code, msg:
            calls["denied"].append((action, code, status)),
    )

    monkeypatch.setattr(
        service.repository,
        "list_pending_approvals",
        lambda user_id: calls["pending"].append(user_id) or PENDING,
    )

    def decide(contract_id, user_id, decision, comment=None):
        calls["decisions"].append((contract_id, user_id, decision, comment))
        return calls.get("decision_result", {
            "contract_id": contract_id,
            "status": "LEGAL_FINANCE_REVIEW"
            if decision == "APPROVED" else "REJECTED",
        })

    monkeypatch.setattr(
        service.repository, "decide_procurement_approval", decide
    )

    return calls


def test_procurement_can_view_pending_approvals(repo):
    result = service.list_pending_approvals(PROCUREMENT)

    assert result == PENDING
    assert repo["pending"] == [PROCUREMENT.user_id]


def test_non_procurement_cannot_view_pending_approvals(repo):
    with pytest.raises(ForbiddenError):
        service.list_pending_approvals(REQUESTER)

    assert repo["denied"][0][0:2] == (
        "VIEW_PENDING_APPROVALS", "ROLE_NOT_ALLOWED"
    )


def test_procurement_can_approve_contract(repo):
    result = service.approve_contract(CONTRACT_ID, PROCUREMENT)

    assert result["status"] == "LEGAL_FINANCE_REVIEW"
    assert repo["decisions"] == [
        (CONTRACT_ID, PROCUREMENT.user_id, "APPROVED", None)
    ]


def test_non_procurement_cannot_approve(repo):
    with pytest.raises(ForbiddenError):
        service.approve_contract(CONTRACT_ID, REQUESTER)

    assert repo["denied"][0][0:2] == ("APPROVE", "ROLE_NOT_ALLOWED")
    assert repo["decisions"] == []


def test_approve_without_pending_approval_is_conflict(repo):
    repo["decision_result"] = None

    with pytest.raises(ConflictError):
        service.approve_contract(CONTRACT_ID, PROCUREMENT)

    assert repo["denied"][0][0:2] == ("APPROVE", "INVALID_APPROVAL")


def test_procurement_can_reject_with_comment(repo):
    result = service.reject_contract(
        CONTRACT_ID, "Supplier terms are unacceptable", PROCUREMENT
    )

    assert result["status"] == "REJECTED"
    assert repo["decisions"] == [
        (
            CONTRACT_ID,
            PROCUREMENT.user_id,
            "REJECTED",
            "Supplier terms are unacceptable",
        )
    ]


def test_rejection_comment_is_trimmed(repo):
    service.reject_contract(CONTRACT_ID, "  Missing details  ", PROCUREMENT)

    assert repo["decisions"][0][3] == "Missing details"


def test_reject_without_comment_is_bad_request(repo):
    with pytest.raises(BusinessRuleError):
        service.reject_contract(CONTRACT_ID, "   ", PROCUREMENT)


def test_non_procurement_cannot_reject(repo):
    with pytest.raises(ForbiddenError):
        service.reject_contract(
            CONTRACT_ID, "Not acceptable", REQUESTER
        )

    assert repo["denied"][0][0:2] == ("REJECT", "ROLE_NOT_ALLOWED")
    assert repo["decisions"] == []


def test_reject_without_pending_approval_is_conflict(repo):
    repo["decision_result"] = None

    with pytest.raises(ConflictError):
        service.reject_contract(
            CONTRACT_ID, "Supplier terms are unacceptable", PROCUREMENT
        )

    assert repo["denied"][0][0:2] == ("REJECT", "INVALID_APPROVAL")
