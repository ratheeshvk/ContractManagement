"""US-12 dashboard API against the seeded database."""

import psycopg
import pytest
from fastapi.testclient import TestClient

from auth import tokens
from database import get_connection
from main import app


pytestmark = pytest.mark.db

STATUSES = (
    "DRAFT", "PROCUREMENT_REVIEW", "LEGAL_FINANCE_REVIEW",
    "APPROVED", "ACTIVE", "REJECTED",
)
USERS = {
    "REQUESTER": "11111111-0000-0000-0000-000000000002",
    "PROCUREMENT": "11111111-0000-0000-0000-000000000003",
    "LEGAL": "11111111-0000-0000-0000-000000000004",
    "FINANCE": "11111111-0000-0000-0000-000000000005",
    "AUDITOR": "11111111-0000-0000-0000-000000000006",
}


def headers(role):
    return {"Authorization": f"Bearer {tokens.issue(USERS[role], role)}"}


@pytest.fixture
def client():
    try:
        get_connection().close()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")
    return TestClient(app)


def test_dashboard_requires_authentication(client):
    assert client.get("/api/dashboard").status_code == 401


@pytest.mark.parametrize("role", USERS)
def test_dashboard_uses_visible_contracts_and_user_unread_count(client, role):
    response = client.get("/api/dashboard", headers=headers(role))
    assert response.status_code == 200, response.text
    dashboard = response.json()

    assert set(dashboard["counts_by_status"]) == set(STATUSES)
    for status in STATUSES:
        rows = client.get(
            "/api/contracts",
            headers=headers(role),
            params={"status": status, "limit": 200},
        )
        assert rows.status_code == 200, rows.text
        assert dashboard["counts_by_status"][status] == len(rows.json())

    recent = client.get(
        "/api/contracts", headers=headers(role), params={"limit": 10}
    )
    assert dashboard["recent_contracts"] == recent.json()

    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM notifications WHERE user_id = %s AND NOT is_read",
            (USERS[role],),
        )
        assert dashboard["unread_notifications"] == cur.fetchone()[0]

    if role in ("PROCUREMENT", "LEGAL", "FINANCE"):
        pending = client.get("/api/approvals/pending", headers=headers(role))
        assert pending.status_code == 200, pending.text
        assert dashboard["my_pending"] == pending.json()
    else:
        assert dashboard["my_pending"] == []


@pytest.mark.parametrize("role", USERS)
def test_dashboard_ending_soon_matches_repository(client, role):
    from dashboard import repository

    dashboard = client.get("/api/dashboard", headers=headers(role)).json()
    expected = repository.ending_soon(USERS[role], role != "REQUESTER", 90)
    assert [row["contract_number"] for row in dashboard["ending_soon"]] == [
        row["contract_number"] for row in expected
    ]


def test_ending_soon_lists_visible_active_contracts_in_the_window(monkeypatch):
    from dashboard import repository

    try:
        conn = get_connection()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")

    class BorrowedConnection:
        def __enter__(self):
            return conn

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    try:
        monkeypatch.setattr(repository, "get_connection", BorrowedConnection)
        with conn.cursor() as cur:
            cur.execute("UPDATE contracts SET status = 'DRAFT' WHERE status = 'ACTIVE'")
            cur.execute(
                """
                INSERT INTO contracts
                    (contract_number, supplier_id, owner_id, title, contract_type,
                     value_usd, start_date, end_date, notice_days, auto_renew, status)
                SELECT 'US12-END-' || v.tag, c.supplier_id, v.owner::uuid, c.title,
                       c.contract_type, c.value_usd, current_date - 300,
                       current_date + v.days, v.notice, v.renew, v.status::contract_status
                FROM contracts c
                CROSS JOIN (VALUES
                    ('A', 60, 30, false, 'ACTIVE', %(requester)s),
                    ('B', 10, 30, true, 'ACTIVE', %(other)s),
                    ('C', 90, 0, false, 'ACTIVE', %(requester)s),
                    ('D', 91, 30, true, 'ACTIVE', %(requester)s),
                    ('E', -1, 30, true, 'ACTIVE', %(requester)s),
                    ('F', 20, 30, true, 'APPROVED', %(requester)s)
                ) AS v(tag, days, notice, renew, status, owner)
                WHERE c.contract_number = 'NS-1001'
                """,
                {"requester": USERS["REQUESTER"], "other": USERS["PROCUREMENT"]},
            )

        rows = repository.ending_soon(USERS["AUDITOR"], True, 90)
        assert [r["contract_number"] for r in rows] == ["US12-END-B", "US12-END-A", "US12-END-C"]
        renewing = rows[0]
        assert renewing["auto_renew"] is True
        assert renewing["days_left"] == 10
        assert (renewing["end_date"] - renewing["notice_date"]).days == 30

        own = repository.ending_soon(USERS["REQUESTER"], False, 90)
        assert [r["contract_number"] for r in own] == ["US12-END-A", "US12-END-C"]

        within_30 = repository.ending_soon(USERS["AUDITOR"], True, 30)
        assert [r["contract_number"] for r in within_30] == ["US12-END-B"]
    finally:
        conn.rollback()
        conn.close()


def test_dashboard_counts_are_not_limited_to_first_page(monkeypatch):
    from tracker import repository

    try:
        conn = get_connection()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")

    class BorrowedConnection:
        def __enter__(self):
            return conn

        def __exit__(self, exc_type, exc_value, traceback):
            return False

    try:
        monkeypatch.setattr(repository, "get_connection", BorrowedConnection)
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO contracts
                    (contract_number, supplier_id, owner_id, title, contract_type,
                     value_usd, start_date, end_date, status)
                SELECT 'US12-TEST-' || n, supplier_id, owner_id, title,
                       contract_type, value_usd, start_date, end_date, 'DRAFT'
                FROM contracts CROSS JOIN generate_series(1, 55) AS n
                WHERE contract_number = 'NS-1001'
                """
            )
        counts = repository.count_by_status(USERS["REQUESTER"], True)
        assert counts["DRAFT"] >= 55
        recent = repository.list_contracts(
            USERS["REQUESTER"], True, None, None, 10, 0
        )
        assert len(recent) == 10
        assert all(
            recent[i]["updated_at"] >= recent[i + 1]["updated_at"]
            for i in range(len(recent) - 1)
        )
    finally:
        conn.rollback()
        conn.close()
