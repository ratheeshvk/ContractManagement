"""US-09 pending queue queries use only approvals from each contract's current round."""

import psycopg
import pytest

from contracts import repository
from database import get_connection


pytestmark = pytest.mark.db


class BorrowedConnection:
    def __init__(self, connection):
        self.connection = connection

    def __enter__(self):
        return self.connection

    def __exit__(self, exc_type, exc_value, traceback):
        return False


@pytest.fixture
def db_connection(monkeypatch):
    try:
        connection = get_connection()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")

    monkeypatch.setattr(
        repository,
        "get_connection",
        lambda: BorrowedConnection(connection),
    )
    yield connection
    connection.rollback()
    connection.close()


def _create_current_round_pending(
    connection,
    contract_number,
    user_email,
    step,
    role,
):
    with connection.cursor() as cur:
        cur.execute(
            "SELECT id FROM contracts WHERE contract_number = %s",
            (contract_number,),
        )
        contract_id = cur.fetchone()[0]
        cur.execute(
            "SELECT id FROM users WHERE email = %s",
            (user_email,),
        )
        user_id = cur.fetchone()[0]
        cur.execute(
            "UPDATE contracts SET round = 2 WHERE id = %s",
            (contract_id,),
        )
        cur.execute(
            """
            UPDATE approvals
            SET decision = 'PENDING',
                assigned_to = NULL,
                decided_by = NULL,
                decided_at = NULL,
                created_at = now() - interval '10 days'
            WHERE contract_id = %s AND round = 1 AND step = %s::approval_step
            """,
            (contract_id, step),
        )
        assert cur.rowcount == 1
        cur.execute(
            """
            INSERT INTO approvals
                (contract_id, round, step, approver_role, decision, created_at)
            VALUES (%s, 2, %s::approval_step, %s::user_role, 'PENDING',
                    now() - interval '2 days')
            """,
            (contract_id, step, role),
        )
    return contract_id, user_id


def test_procurement_queue_excludes_pending_approvals_from_older_rounds(db_connection):
    contract_id, user_id = _create_current_round_pending(
        db_connection,
        "NS-1002",
        "procurement@northstar.test",
        "PROCUREMENT",
        "PROCUREMENT",
    )

    result = repository.list_pending_approvals(user_id)

    assert [(item["contract_id"], item["round"]) for item in result] == [
        (contract_id, 2)
    ]


def test_legal_and_finance_queues_exclude_older_rounds(db_connection):
    legal_contract, legal_user = _create_current_round_pending(
        db_connection,
        "NS-1003",
        "legal@northstar.test",
        "LEGAL",
        "LEGAL",
    )
    finance_contract, finance_user = _create_current_round_pending(
        db_connection,
        "NS-1003",
        "finance@northstar.test",
        "FINANCE",
        "FINANCE",
    )

    legal = repository.list_pending_review_approvals(legal_user, "LEGAL")
    finance = repository.list_pending_review_approvals(finance_user, "FINANCE")

    assert [(item["contract_id"], item["round"]) for item in legal] == [
        (legal_contract, 2)
    ]
    assert "id" in legal[0] and "approval_id" not in legal[0]
    assert [
        (item["contract_id"], item["round"])
        for item in finance
        if item["contract_id"] == finance_contract
    ] == [(finance_contract, 2)]


def test_procurement_queue_is_ordered_oldest_first(db_connection):
    with db_connection.cursor() as cur:
        cur.execute(
            "UPDATE contracts SET status = 'PROCUREMENT_REVIEW' "
            "WHERE contract_number = 'NS-1004'"
        )

    older_contract, user_id = _create_current_round_pending(
        db_connection,
        "NS-1004",
        "procurement@northstar.test",
        "PROCUREMENT",
        "PROCUREMENT",
    )
    with db_connection.cursor() as cur:
        cur.execute(
            """
            UPDATE approvals
            SET created_at = now() - interval '5 days'
            WHERE contract_id = %s AND round = 2 AND step = 'PROCUREMENT'
            """,
            (older_contract,),
        )

    result = repository.list_pending_approvals(user_id)

    assert [item["contract_number"] for item in result] == ["NS-1004", "NS-1002"]
    assert result[0]["contract_id"] == older_contract
    assert result[0]["created_at"] < result[1]["created_at"]
