"""US-11 end to end through the API against the seeded database (skipped if unreachable)."""
import psycopg
import pytest
from fastapi.testclient import TestClient

from auth import tokens
from database import get_connection
from main import app


def bearer(user_id, role):
    return {"Authorization": f"Bearer {tokens.issue(user_id, role)}"}


REQUESTER1 = bearer("11111111-0000-0000-0000-000000000001", "REQUESTER")
REQUESTER2 = bearer("11111111-0000-0000-0000-000000000002", "REQUESTER")
AUDITOR = bearer("11111111-0000-0000-0000-000000000006", "AUDITOR")
NS_1001 = "33333333-0000-0000-0000-000000001001"  # requester1, Draft
NS_1004 = "33333333-0000-0000-0000-000000001004"  # requester1, Approved
NS_1006 = "33333333-0000-0000-0000-000000001006"  # requester1, Rejected by Legal

pytestmark = pytest.mark.db


@pytest.fixture
def client():
    try:
        get_connection().close()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")
    return TestClient(app)


def test_auditor_reads_a_trail_with_who_what_when_and_the_reject(client):
    r = client.get(f"/api/contracts/{NS_1006}/audit", headers=AUDITOR)
    assert r.status_code == 200, r.text
    rows = r.json()
    assert [row["created_at"] for row in rows] == sorted(row["created_at"] for row in rows)
    assert rows[0]["action"] == "CREATE" and rows[0]["actor"]["name"] == "Arun Kumar"
    reject = next(row for row in rows if row["action"] == "REJECT")
    assert (reject["actor"]["name"], reject["from_status"], reject["to_status"], reject["result"]) == (
        "Ravi Kumar", "LEGAL_FINANCE_REVIEW", "REJECTED", "ALLOWED")
    assert reject["detail"]["comment"] == "Liability cap missing in section 9"
    assert any(row["result"] == "DENIED" for row in rows)
    assert {row["contract_number"] for row in rows} == {"NS-1006"}


def test_owner_reads_their_own_trail(client):
    r = client.get(f"/api/contracts/{NS_1004}/audit", headers=REQUESTER1)
    assert r.status_code == 200, r.text
    assert ("EXECUTE", "DENIED") in {(row["action"], row["result"]) for row in r.json()}


def test_other_requester_cannot_see_the_trail_exists(client):
    r = client.get(f"/api/contracts/{NS_1001}/audit", headers=REQUESTER2)
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "CONTRACT_NOT_FOUND"


def test_search_pages_do_not_overlap(client):
    first = client.get("/api/audit?limit=2", headers=AUDITOR).json()
    second = client.get("/api/audit?limit=2&offset=2", headers=AUDITOR).json()
    both = client.get("/api/audit?limit=4", headers=AUDITOR).json()
    assert len(first) == 2
    assert [row["id"] for row in first + second] == [row["id"] for row in both]


def test_search_by_result_returns_only_denied_rows_newest_first(client):
    rows = client.get("/api/audit?result=DENIED", headers=AUDITOR).json()
    assert rows and {row["result"] for row in rows} == {"DENIED"}
    assert [row["created_at"] for row in rows] == sorted((row["created_at"] for row in rows),
                                                         reverse=True)


def test_search_by_contract_matches_the_contract_trail(client):
    searched = client.get(f"/api/audit?contract_id={NS_1006}", headers=AUDITOR).json()
    trail = client.get(f"/api/contracts/{NS_1006}/audit", headers=AUDITOR).json()
    assert [row["id"] for row in searched] == [row["id"] for row in reversed(trail)]


def test_requester_cannot_search(client):
    assert client.get("/api/audit", headers=REQUESTER1).status_code == 403


@pytest.mark.parametrize("sql", ["UPDATE audit_log SET action = 'TAMPERED'",
                                 "DELETE FROM audit_log"])
def test_the_app_user_cannot_change_or_delete_audit_rows(client, sql):
    with get_connection() as conn:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute(sql)
        conn.rollback()
