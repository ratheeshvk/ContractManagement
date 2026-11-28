"""US-10 end to end against the seeded database (skipped if unreachable).
The story's approve-based tests arrive with US-04; until then, US-01 actions prove the same rules."""
import psycopg
import pytest
from fastapi.testclient import TestClient

from database import get_connection
from main import app

AUDITOR_ID = "11111111-0000-0000-0000-000000000006"
NS_1002 = "33333333-0000-0000-0000-000000001002"  # requester1, in Procurement review

pytestmark = pytest.mark.db


@pytest.fixture
def client():
    try:
        get_connection().close()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")
    return TestClient(app)


def login(client, email):
    r = client.post("/api/auth/login", json={"email": email})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def contract_status(contract_id):
    with get_connection() as conn:
        return conn.execute("SELECT status::text FROM contracts WHERE id = %s",
                            (contract_id,)).fetchone()[0]


def denied_rows(actor_id, action):
    with get_connection() as conn:
        return conn.execute(
            "SELECT count(*) FROM audit_log WHERE actor_id = %s AND action = %s "
            "AND result = 'DENIED'", (actor_id, action)).fetchone()[0]


@pytest.mark.parametrize("email,name,role", [
    ("requester1@northstar.test", "Arun Kumar", "REQUESTER"),
    ("procurement@northstar.test", "Dana Lee", "PROCUREMENT"),
    ("legal@northstar.test", "Ravi Kumar", "LEGAL"),
    ("finance@northstar.test", "Maria Chen", "FINANCE"),
    ("auditor@northstar.test", "Sam Wilson", "AUDITOR"),
])
def test_every_seeded_role_can_sign_in(client, email, name, role):
    me = client.get("/api/me", headers=login(client, email)).json()
    assert (me["email"], me["name"], me["role"]) == (email, name, role)


def test_no_token_is_401(client):
    assert client.get("/api/suppliers").status_code == 401


def test_wrong_role_is_403_writes_denied_and_leaves_status(client):
    before = denied_rows(AUDITOR_ID, "DELETE")
    r = client.delete(f"/api/contracts/{NS_1002}", headers=login(client, "auditor@northstar.test"))
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "ROLE_NOT_ALLOWED"
    assert denied_rows(AUDITOR_ID, "DELETE") == before + 1
    assert contract_status(NS_1002) == "PROCUREMENT_REVIEW"


def test_action_not_valid_for_status_is_409_with_a_clear_message(client):
    r = client.delete(f"/api/contracts/{NS_1002}", headers=login(client, "requester1@northstar.test"))
    assert r.status_code == 409
    assert r.json()["error"] == {"code": "NOT_DRAFT", "message": "Only a Draft contract can be changed",
                                 "status": 409}
    assert contract_status(NS_1002) == "PROCUREMENT_REVIEW"
