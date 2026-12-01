"""US-13 notification API with database changes rolled back after each test."""

from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from auth import tokens
from database import get_connection
from main import app


pytestmark = pytest.mark.db

REQUESTER = "11111111-0000-0000-0000-000000000001"
LEGAL = "11111111-0000-0000-0000-000000000004"
CONTRACT = "33333333-0000-0000-0000-000000001001"


def headers(user_id, role):
    return {"Authorization": f"Bearer {tokens.issue(user_id, role)}"}


@pytest.fixture
def api(monkeypatch):
    from notifications import repository

    try:
        conn = get_connection()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")

    class BorrowedConnection:
        def __enter__(self):
            return conn

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    monkeypatch.setattr(repository, "get_connection", BorrowedConnection)
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO notifications (id, user_id, contract_id, type, message, created_at)
            VALUES (%s, %s, %s, 'STEP_REJECTED', 'Rejection reason: test', now()),
                   (%s, %s, %s, 'STEP_ASSIGNED', 'Other user', now())
            """,
            (uuid4(), REQUESTER, CONTRACT, uuid4(), LEGAL, CONTRACT),
        )
    yield TestClient(app), conn
    conn.rollback()
    conn.close()


def test_notification_endpoints_require_authentication(api):
    client, _ = api
    assert client.get("/api/notifications").status_code == 401
    assert client.post("/api/notifications/read-all").status_code == 401


def test_list_is_scoped_to_caller_newest_first_and_filters_unread(api):
    client, _ = api
    response = client.get("/api/notifications", headers=headers(REQUESTER, "REQUESTER"))
    assert response.status_code == 200, response.text
    rows = response.json()
    assert rows[0]["message"] == "Rejection reason: test"
    assert all(row["message"] != "Other user" for row in rows)
    assert all(a["created_at"] >= b["created_at"] for a, b in zip(rows, rows[1:]))
    assert rows[0]["contract_number"] == "NS-1001"
    unread = client.get(
        "/api/notifications?unread=true", headers=headers(REQUESTER, "REQUESTER")
    ).json()
    assert all(not row["is_read"] for row in unread)


def test_mark_one_read_is_idempotent_and_rejects_other_users(api):
    client, conn = api
    requester_headers = headers(REQUESTER, "REQUESTER")
    rows = client.get("/api/notifications?unread=true", headers=requester_headers).json()
    notification_id = rows[0]["id"]
    forbidden = client.post(
        f"/api/notifications/{notification_id}/read", headers=headers(LEGAL, "LEGAL")
    )
    assert forbidden.status_code == 403
    first = client.post(f"/api/notifications/{notification_id}/read", headers=requester_headers)
    assert first.status_code == 200, first.text
    assert first.json()["is_read"] is True
    assert first.json()["read_at"]
    again = client.post(f"/api/notifications/{notification_id}/read", headers=requester_headers)
    assert again.json()["read_at"] == first.json()["read_at"]
    after = client.get("/api/notifications?unread=true", headers=requester_headers).json()
    assert len(after) == len(rows) - 1
    missing = client.post(f"/api/notifications/{uuid4()}/read", headers=requester_headers)
    assert missing.status_code == 404
    with conn.cursor() as cur:
        cur.execute("SELECT is_read FROM notifications WHERE id = %s", (notification_id,))
        assert cur.fetchone()[0] is True


def test_read_all_updates_only_caller_and_reports_newly_read_count(api):
    client, _ = api
    requester_headers = headers(REQUESTER, "REQUESTER")
    before = client.get("/api/notifications?unread=true", headers=requester_headers).json()
    legal_before = client.get(
        "/api/notifications?unread=true", headers=headers(LEGAL, "LEGAL")
    ).json()
    response = client.post("/api/notifications/read-all", headers=requester_headers)
    assert response.status_code == 200, response.text
    assert response.json() == {"updated": len(before)}
    assert client.get("/api/notifications?unread=true", headers=requester_headers).json() == []
    assert client.post("/api/notifications/read-all", headers=requester_headers).json() == {"updated": 0}
    assert client.get(
        "/api/notifications?unread=true", headers=headers(LEGAL, "LEGAL")
    ).json() == legal_before


def test_assignment_notifies_named_assignee_or_all_users_in_role(api):
    from notifications.events import notify_assignment

    _, conn = api
    second_legal = uuid4()
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO users (id, name, email, role) VALUES (%s, %s, %s, 'LEGAL')",
            (second_legal, "Second Legal", f"{second_legal}@example.test"),
        )
        assert notify_assignment(cur, CONTRACT, "LEGAL", LEGAL, "Named assignment") == 1
        assert notify_assignment(cur, CONTRACT, "LEGAL", None, "Role assignment") == 2
        cur.execute(
            "SELECT user_id, message FROM notifications WHERE message IN (%s, %s)",
            ("Named assignment", "Role assignment"),
        )
        rows = {(str(user_id), message) for user_id, message in cur.fetchall()}
    assert rows == {
        (LEGAL, "Named assignment"),
        (LEGAL, "Role assignment"),
        (str(second_legal), "Role assignment"),
    }


def test_submission_and_procurement_approval_notify_new_roles(api, monkeypatch):
    from contracts import repository as contracts_repository
    from workflow import repository as workflow_repository

    _, conn = api

    class BorrowedConnection:
        def __enter__(self):
            return conn

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    monkeypatch.setattr(workflow_repository, "get_connection", BorrowedConnection)
    monkeypatch.setattr(contracts_repository, "get_connection", BorrowedConnection)
    procurement = "11111111-0000-0000-0000-000000000003"
    assert workflow_repository.submit_contract(CONTRACT, REQUESTER) is not None
    result = contracts_repository.decide_procurement_approval(CONTRACT, procurement, "APPROVED")
    assert result["status"] == "LEGAL_FINANCE_REVIEW"
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT u.role::text, n.type::text
            FROM notifications n JOIN users u ON u.id = n.user_id
            WHERE n.contract_id = %s AND n.created_at >= now()
            """,
            (CONTRACT,),
        )
        events = cur.fetchall()
    assert ("PROCUREMENT", "STEP_ASSIGNED") in events
    assert ("LEGAL", "STEP_ASSIGNED") in events
    assert ("FINANCE", "STEP_ASSIGNED") in events
    assert ("REQUESTER", "STEP_APPROVED") in events


@pytest.mark.parametrize("decision", ["APPROVED", "REJECTED"])
def test_review_decisions_notify_owner_and_procurement(api, monkeypatch, decision):
    from contracts import repository as contracts_repository

    _, conn = api

    class BorrowedConnection:
        def __enter__(self):
            return conn

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    monkeypatch.setattr(contracts_repository, "get_connection", BorrowedConnection)
    contract_id = "33333333-0000-0000-0000-000000001003"
    finance_id = "11111111-0000-0000-0000-000000000005"
    result = contracts_repository.decide_review_approval(
        contract_id, finance_id, "FINANCE", decision, "Missing clause"
    )
    assert result["status"] == ("APPROVED" if decision == "APPROVED" else "REJECTED")
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT n.type::text, n.message, u.role::text
            FROM notifications n JOIN users u ON u.id = n.user_id
            WHERE n.contract_id = %s AND n.created_at >= now()
            ORDER BY n.type
            """,
            (contract_id,),
        )
        created = cur.fetchall()
    if decision == "REJECTED":
        assert any(kind == "STEP_REJECTED" and "Missing clause" in msg and role == "REQUESTER"
                   for kind, msg, role in created)
        assert not any(kind == "READY_TO_EXECUTE" for kind, _, _ in created)
    else:
        assert any(kind == "STEP_APPROVED" and role == "REQUESTER" for kind, _, role in created)
        assert any(kind == "READY_TO_EXECUTE" and role == "PROCUREMENT" for kind, _, role in created)
