"""US-00 checks against the real database from DATABASE_URL (skipped if unreachable)."""

from pathlib import Path

import psycopg
import pytest

from database import get_connection

SEED_FILE = Path(__file__).resolve().parents[2] / "database" / "04_sample_data.sql"

TABLES = {
    "users", "suppliers", "contracts", "contract_documents",
    "approvals", "audit_log", "notifications",
}
ENUMS = {
    "user_role", "supplier_status", "contract_kind", "contract_status",
    "approval_step", "decision", "access_role", "audit_result", "notification_type",
}
SEED_COUNTS = {
    "users": 6, "suppliers": 5, "contracts": 9, "contract_documents": 10,
    "approvals": 18, "notifications": 6, "audit_log": 47,
}

pytestmark = pytest.mark.db


@pytest.fixture
def conn():
    try:
        connection = get_connection()
    except (RuntimeError, psycopg.OperationalError) as exc:
        pytest.skip(f"database not available: {exc}")
    yield connection
    connection.rollback()
    connection.close()


def scalar(conn, sql, params=None):
    with conn.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchone()[0]


def counts(conn):
    """Seed rows only: other tests add audit rows, which can never be removed."""
    result = {table: scalar(conn, f"SELECT count(*) FROM {table}") for table in SEED_COUNTS}
    result["audit_log"] = scalar(conn, "SELECT count(*) FROM audit_log WHERE detail ? 'seed_key'")
    return result


def contract_id(conn, number):
    return scalar(conn, "SELECT id FROM contracts WHERE contract_number = %s", (number,))


def test_tables_and_enums_exist(conn):
    tables = scalar(
        conn,
        "SELECT array_agg(table_name::text) FROM information_schema.tables "
        "WHERE table_schema = 'public'",
    )
    enums = scalar(conn, "SELECT array_agg(typname::text) FROM pg_type WHERE typtype = 'e'")
    assert TABLES <= set(tables)
    assert ENUMS <= set(enums)


def test_end_date_before_start_date_is_rejected(conn):
    with pytest.raises(psycopg.errors.CheckViolation):
        conn.execute(
            "INSERT INTO contracts (contract_number, supplier_id, owner_id, title, "
            "contract_type, value_usd, start_date, end_date) "
            "SELECT 'NS-TEST-1', s.id, u.id, 'Bad dates', 'SUPPLY', 1, "
            "'2027-12-31', '2027-01-01' FROM suppliers s, users u LIMIT 1"
        )


def test_parent_on_non_child_is_rejected(conn):
    with pytest.raises(psycopg.errors.CheckViolation):
        conn.execute(
            "INSERT INTO contracts (contract_number, contract_kind, parent_contract_id, "
            "supplier_id, owner_id, title, contract_type, value_usd, start_date, end_date) "
            "SELECT 'NS-TEST-2', 'STANDALONE', c.id, c.supplier_id, c.owner_id, 'Bad parent', "
            "'SUPPLY', 1, '2027-01-01', '2027-12-31' FROM contracts c "
            "WHERE c.contract_number = 'NS-1042'"
        )


def test_duplicate_step_in_round_is_rejected(conn):
    with pytest.raises(psycopg.errors.UniqueViolation):
        conn.execute(
            "INSERT INTO approvals (contract_id, round, step, approver_role) "
            "VALUES (%s, 1, 'PROCUREMENT', 'PROCUREMENT')",
            (contract_id(conn, "NS-1002"),),
        )


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE audit_log SET action = 'TAMPERED'",
        "DELETE FROM audit_log",
        "TRUNCATE audit_log",
    ],
)
def test_app_user_cannot_change_audit_log(conn, sql):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute(sql)


def test_app_user_can_insert_audit_log(conn):
    conn.execute(
        "INSERT INTO audit_log (contract_id, actor_id, action, result) "
        "SELECT c.id, c.owner_id, 'TEST', 'ALLOWED' FROM contracts c "
        "WHERE c.contract_number = 'NS-1001'"
    )


def test_seed_counts(conn):
    assert counts(conn) == SEED_COUNTS
    roles = dict(conn.execute("SELECT role::text, count(*) FROM users GROUP BY role").fetchall())
    assert roles == {"REQUESTER": 2, "PROCUREMENT": 1, "LEGAL": 1, "FINANCE": 1, "AUDITOR": 1}


def test_seed_has_active_master_with_child(conn):
    child_status = scalar(
        conn,
        "SELECT child.status::text FROM contracts child "
        "JOIN contracts master ON master.id = child.parent_contract_id "
        "WHERE master.contract_kind = 'MASTER' AND master.status = 'ACTIVE'",
    )
    assert child_status == "LEGAL_FINANCE_REVIEW"


def test_second_seed_run_adds_no_rows(conn):
    before = counts(conn)
    conn.rollback()
    with get_connection(autocommit=True) as seed_conn:
        seed_conn.execute(SEED_FILE.read_text())
    assert counts(conn) == before
