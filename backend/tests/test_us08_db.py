"""US-08 end to end through the API against the seeded database (skipped if unreachable)."""
import psycopg
import pytest
from fastapi.testclient import TestClient

from auth import tokens
from database import get_connection
from main import app


def bearer(user_id, role):
    return {"Authorization": f"Bearer {tokens.issue(user_id, role)}"}


PROCUREMENT = bearer("11111111-0000-0000-0000-000000000003", "PROCUREMENT")
REQUESTER1 = bearer("11111111-0000-0000-0000-000000000001", "REQUESTER")
REQUESTER2 = bearer("11111111-0000-0000-0000-000000000002", "REQUESTER")
NS_1003 = "33333333-0000-0000-0000-000000001003"  # requester2, Legal approved, Finance pending
NS_1004 = "33333333-0000-0000-0000-000000001004"  # requester1, Approved
NS_1006 = "33333333-0000-0000-0000-000000001006"  # requester1, Rejected by Legal
NS_1042_01 = "33333333-0000-0000-0000-000000104201"  # child of requester1's master NS-1042

pytestmark = pytest.mark.db


@pytest.fixture
def client():
    try:
        get_connection().close()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")
    return TestClient(app)


def test_tracker_in_review_shows_steps_and_who_it_is_with(client):
    r = client.get(f"/api/contracts/{NS_1003}/tracker", headers=PROCUREMENT)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "LEGAL_FINANCE_REVIEW"
    assert [(a["step"], a["decision"]) for a in body["approvals"]] == [
        ("PROCUREMENT", "APPROVED"), ("LEGAL", "APPROVED"), ("FINANCE", "PENDING")]
    assert body["approvals"][1]["by"] == "Ravi Kumar" and body["approvals"][1]["at"]
    assert body["with"] == [{"step": "FINANCE", "role": "FINANCE", "user": None}]
    assert body["waiting_days"] == 6


def test_tracker_shows_the_rejection_reason(client):
    body = client.get(f"/api/contracts/{NS_1006}/tracker", headers=REQUESTER1).json()
    legal = next(a for a in body["approvals"] if a["step"] == "LEGAL")
    assert legal["decision"] == "REJECTED"
    assert legal["comment"] == "Liability cap missing in section 9"
    assert body["with"] == [] and body["waiting_days"] is None


def test_requester_cannot_see_someone_elses_contract(client):
    assert client.get(f"/api/contracts/{NS_1004}/tracker", headers=REQUESTER2).status_code == 404
    assert client.get(f"/api/contracts/{NS_1004}", headers=REQUESTER2).status_code == 404


def test_requester_sees_the_children_of_their_master(client):
    r = client.get(f"/api/contracts/{NS_1042_01}", headers=REQUESTER1)
    assert r.status_code == 200, r.text
    assert r.json()["parent"]["contract_number"] == "NS-1042"
    numbers = {c["contract_number"] for c in client.get("/api/contracts", headers=REQUESTER1).json()}
    assert "NS-1042-01" in numbers and "NS-1003" not in numbers


def test_list_filtered_by_status_matches_the_trackers(client):
    rows = client.get("/api/contracts?status=LEGAL_FINANCE_REVIEW", headers=PROCUREMENT).json()
    assert {r["contract_number"] for r in rows} == {"NS-1003", "NS-1042-01"}
    for row in rows:
        tracker = client.get(f"/api/contracts/{row['id']}/tracker", headers=PROCUREMENT).json()
        assert row["status"] == tracker["status"] == "LEGAL_FINANCE_REVIEW"
        assert row["with"] == tracker["with"]
        assert row["waiting_days"] == tracker["waiting_days"]


def test_unknown_status_filter_is_400(client):
    r = client.get("/api/contracts?status=PENDING", headers=PROCUREMENT)
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"

def test_list_is_paged_with_limit_and_offset(client):
    everything = [r["id"] for r in client.get("/api/contracts", headers=PROCUREMENT).json()]
    first = client.get("/api/contracts?limit=2", headers=PROCUREMENT).json()
    second = client.get("/api/contracts?limit=2&offset=2", headers=PROCUREMENT).json()
    assert [r["id"] for r in first + second] == everything[:4]

@pytest.mark.parametrize("query", ["limit=0", "limit=201", "offset=-1"])
def test_page_size_outside_the_allowed_range_is_400(client, query):
    r = client.get(f"/api/contracts?{query}", headers=PROCUREMENT)
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"