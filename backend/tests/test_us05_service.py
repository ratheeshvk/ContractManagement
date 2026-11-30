
"""US-05 Legal and Finance review business rules with the repository mocked."""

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
FINANCE = CurrentUser(
    user_id=uuid4(), role="FINANCE", full_name="Finance User"
)
REQUESTER = CurrentUser(
    user_id=uuid4(), role="REQUESTER", full_name="Requester User"
)

CONTRACT_ID = uuid4()

LEGAL_PENDING = [{"approval_id": uuid4(), "step": "LEGAL"}]
FINANCE_PENDING = [{"approval_id": uuid4(), "step": "FINANCE"}]


@pytest.fixture
def repo(monkeypatch):
    calls = {
        "denied": [],
        "pending": [],
        "decisions": [],
    }

    monkeypatch.setattr(
        audit.repository,
        "record_denied",
        lambda cid, uid, action, status, code, msg:
            calls["denied"].append((action, code, status)),
    )

    def list_pending(user_id, role):
        calls["pending"].append((user_id, role))
        return LEGAL_PENDING if role == "LEGAL" else FINANCE_PENDING

    def decide(contract_id, user_id, role, decision, comment=None):
        calls["decisions"].append(
            (contract_id, user_id, role, decision, comment)
        )
        return calls.get(
            "decision_result",
            {
                "contract_id": contract_id,
                "status": (
                    "APPROVED"
                    if decision == "APPROVED"
                    else "REJECTED"
                ),
            },
        )

    monkeypatch.setattr(
        service.repository,
        "list_pending_review_approvals",
        list_pending,
    )
    monkeypatch.setattr(
        service.repository,
        "decide_review_approval",
        decide,
    )

    return calls


def test_legal_can_view_legal_pending_approvals(repo):
    result = service.list_pending_approvals(LEGAL)

    assert result == LEGAL_PENDING
    assert repo["pending"] == [(LEGAL.user_id, "LEGAL")]


def test_finance_can_view_finance_pending_approvals(repo):
    result = service.list_pending_approvals(FINANCE)

    assert result == FINANCE_PENDING
    assert repo["pending"] == [(FINANCE.user_id, "FINANCE")]


def test_requester_cannot_view_pending_approvals(repo):
    with pytest.raises(ForbiddenError):
        service.list_pending_approvals(REQUESTER)

    assert repo["denied"][0][0:2] == (
        "VIEW_PENDING_APPROVALS",
        "ROLE_NOT_ALLOWED",
    )


def test_legal_can_approve_contract(repo):
    result = service.approve_contract(CONTRACT_ID, LEGAL)

    assert result["status"] == "APPROVED"
    assert repo["decisions"] == [
        (CONTRACT_ID, LEGAL.user_id, "LEGAL", "APPROVED", None)
    ]


def test_finance_can_approve_contract(repo):
    result = service.approve_contract(CONTRACT_ID, FINANCE)

    assert result["status"] == "APPROVED"
    assert repo["decisions"] == [
        (CONTRACT_ID, FINANCE.user_id, "FINANCE", "APPROVED", None)
    ]


def test_legal_can_reject_with_comment(repo):
    result = service.reject_contract(
        CONTRACT_ID,
        "Legal terms are unacceptable",
        LEGAL,
    )

    assert result["status"] == "REJECTED"
    assert repo["decisions"] == [
        (
            CONTRACT_ID,
            LEGAL.user_id,
            "LEGAL",
            "REJECTED",
            "Legal terms are unacceptable",
        )
    ]


def test_finance_can_reject_with_comment(repo):
    result = service.reject_contract(
        CONTRACT_ID,
        "Budget exceeded",
        FINANCE,
    )

    assert result["status"] == "REJECTED"
    assert repo["decisions"] == [
        (
            CONTRACT_ID,
            FINANCE.user_id,
            "FINANCE",
            "REJECTED",
            "Budget exceeded",
        )
    ]


def test_rejection_comment_is_trimmed(repo):
    service.reject_contract(
        CONTRACT_ID,
        "  Missing financial details  ",
        FINANCE,
    )

    assert repo["decisions"][0][4] == "Missing financial details"


def test_legal_cannot_reject_without_comment(repo):
    with pytest.raises(BusinessRuleError):
        service.reject_contract(CONTRACT_ID, "   ", LEGAL)

    assert repo["decisions"] == []


def test_finance_cannot_reject_without_comment(repo):
    with pytest.raises(BusinessRuleError):
        service.reject_contract(CONTRACT_ID, "", FINANCE)

    assert repo["decisions"] == []


def test_requester_cannot_approve_contract(repo):
    with pytest.raises(ForbiddenError):
        service.approve_contract(CONTRACT_ID, REQUESTER)

    assert repo["decisions"] == []


def test_requester_cannot_reject_contract(repo):
    with pytest.raises(ForbiddenError):
        service.reject_contract(CONTRACT_ID, "Not acceptable", REQUESTER)

    assert repo["decisions"] == []


def test_legal_approval_without_pending_step_is_conflict(repo):
    repo["decision_result"] = None

    with pytest.raises(ConflictError):
        service.approve_contract(CONTRACT_ID, LEGAL)

    assert repo["denied"][0][0:2] == ("APPROVE", "INVALID_APPROVAL")


def test_finance_rejection_without_pending_step_is_conflict(repo):
    repo["decision_result"] = None

    with pytest.raises(ConflictError):
        service.reject_contract(
            CONTRACT_ID,
            "Budget exceeded",
            FINANCE,
        )

    assert repo["denied"][0][0:2] == ("REJECT", "INVALID_APPROVAL")


# ---------------------------------------------------------
# US-05: Cross-role authorization tests
# ---------------------------------------------------------


def test_legal_cannot_approve_finance_step(repo):
    repo["decision_result"] = {"error": "WRONG_APPROVAL_STEP"}

    with pytest.raises(ForbiddenError):
        service.approve_contract(CONTRACT_ID, LEGAL)

    assert repo["denied"][0][0:2] == (
        "APPROVE",
        "WRONG_APPROVAL_STEP",
    )


def test_finance_cannot_approve_legal_step(repo):
    repo["decision_result"] = {"error": "WRONG_APPROVAL_STEP"}

    with pytest.raises(ForbiddenError):
        service.approve_contract(CONTRACT_ID, FINANCE)

    assert repo["denied"][0][0:2] == (
        "APPROVE",
        "WRONG_APPROVAL_STEP",
    )


def test_legal_cannot_reject_finance_step(repo):
    repo["decision_result"] = {"error": "WRONG_APPROVAL_STEP"}

    with pytest.raises(ForbiddenError):
        service.reject_contract(
            CONTRACT_ID,
            "Not my review step",
            LEGAL,
        )

    assert repo["denied"][0][0:2] == (
        "REJECT",
        "WRONG_APPROVAL_STEP",
    )


def test_finance_cannot_reject_legal_step(repo):
    repo["decision_result"] = {"error": "WRONG_APPROVAL_STEP"}

    with pytest.raises(ForbiddenError):
        service.reject_contract(
            CONTRACT_ID,
            "Not my review step",
            FINANCE,
        )

    assert repo["denied"][0][0:2] == (
        "REJECT",
        "WRONG_APPROVAL_STEP",
    )
