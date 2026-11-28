"""US-01 end to end through the API against the seeded database (skipped if unreachable)."""
import psycopg
import pytest
from fastapi.testclient import TestClient

from auth import tokens
from database import get_connection
from main import app



def bearer(user_id, role):
    return {"Authorization": f"Bearer {tokens.issue(user_id, role)}"}


LEGAL_ID = "11111111-0000-0000-0000-000000000004"
REQUESTER1 = bearer("11111111-0000-0000-0000-000000000001", "REQUESTER")
REQUESTER2 = bearer("11111111-0000-0000-0000-000000000002", "REQUESTER")
LEGAL = bearer(LEGAL_ID, "LEGAL")
NS_1002 = "33333333-0000-0000-0000-000000001002"  # requester1, in Procurement review
BODY = {
    "supplier_id": "22222222-0000-0000-0000-000000000004", "title": "US-01 test contract",
    "contract_type": "SUPPLY", "value_usd": 1000, "start_date": "2027-01-01",
    "end_date": "2027-06-30", "notice_days": 30,
}

pytestmark = pytest.mark.db


@pytest.fixture
def client():
    try:
        get_connection().close()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")
    return TestClient(app)


def audit_rows(contract_id):
    with get_connection() as conn:
        return conn.execute(
            "SELECT action, result::text, detail->>'code' FROM audit_log "
            "WHERE contract_id = %s ORDER BY id", (contract_id,)).fetchall()


def test_create_edit_delete_draft_with_audit(client):
    created = client.post("/api/contracts", json=BODY, headers=REQUESTER1)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["status"] == "DRAFT" and body["round"] == 0
    assert body["contract_number"].startswith("NS-")
    assert body["owner"]["name"] == "Arun Kumar"
    contract_id = body["id"]
    try:
        edited = client.put(f"/api/contracts/{contract_id}",
                            json={**BODY, "title": "Renamed"}, headers=REQUESTER1)
        assert edited.status_code == 200 and edited.json()["title"] == "Renamed"
        assert client.put(f"/api/contracts/{contract_id}", json=BODY,
                          headers=REQUESTER2).status_code == 403
    finally:
        assert client.delete(f"/api/contracts/{contract_id}", headers=REQUESTER1).status_code == 204

    assert audit_rows(contract_id) == [
        ("CREATE", "ALLOWED", None), ("EDIT", "ALLOWED", None),
        ("EDIT", "DENIED", "NOT_OWNER"), ("DELETE", "ALLOWED", None),
    ]


def test_edit_after_submit_is_409_and_audited(client):
    before = len(audit_rows(NS_1002))
    r = client.put(f"/api/contracts/{NS_1002}", json=BODY, headers=REQUESTER1)
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "NOT_DRAFT"
    assert audit_rows(NS_1002)[before:] == [("EDIT", "DENIED", "NOT_DRAFT")]


def test_wrong_role_is_403_and_audited(client):
    def denied_creates():
        with get_connection() as conn:
            return conn.execute(
                "SELECT count(*) FROM audit_log WHERE actor_id = %s AND action = 'CREATE' "
                "AND result = 'DENIED'", (LEGAL_ID,)).fetchone()[0]

    before = denied_creates()
    r = client.post("/api/contracts", json=BODY, headers=LEGAL)
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "ROLE_NOT_ALLOWED"
    assert denied_creates() == before + 1


def test_missing_user_is_401(client):
    r = client.post("/api/contracts", json=BODY)
    assert r.status_code == 401
    assert r.json()["error"] == {"code": "UNAUTHENTICATED", "message": "Sign in to continue",
                                 "status": 401}


def test_suppliers_are_listed(client):
    r = client.get("/api/suppliers", headers=REQUESTER1)
    assert r.status_code == 200
    assert [s["name"] for s in r.json()][0] == "Apex Managed Services"
