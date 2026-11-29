"""repository.py: the only place that knows SQL for documents. Parameterized (%s), never string-built.
A new version, the old version losing its 'current' marker and the audit row are saved together."""
from typing import Optional
from uuid import UUID

from psycopg.rows import dict_row

from database import get_connection
from repository import write_audit

_DOCUMENT_SELECT = """
    SELECT d.id, d.contract_id, d.version, d.file_name, d.file_path,
           d.access_role::text AS access_role, d.is_current,
           CASE WHEN d.is_current THEN 'CURRENT' ELSE 'SUPERSEDED' END AS status,
           json_build_object('id', u.id, 'name', u.name) AS uploaded_by,
           d.uploaded_at
    FROM contract_documents d
    JOIN users u ON u.id = d.uploaded_by
"""


def add_document(contract_id: UUID, user_id: UUID, file_name: str, file_path: str,
                 access_role: str) -> Optional[dict]:
    """Store the next version and mark it current. Returns None if the contract is no longer a Draft."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        # Lock the contract row: two simultaneous uploads get versions 1 and 2, never 1 and 1.
        cur.execute("SELECT status FROM contracts WHERE id = %s FOR UPDATE", (contract_id,))
        contract = cur.fetchone()
        if contract is None or contract["status"] != "DRAFT":
            return None
        cur.execute("SELECT COALESCE(MAX(version), 0) + 1 AS next_version "
                    "FROM contract_documents WHERE contract_id = %s", (contract_id,))
        version = cur.fetchone()["next_version"]
        cur.execute("UPDATE contract_documents SET is_current = false "
                    "WHERE contract_id = %s AND is_current", (contract_id,))
        cur.execute(
            """
            INSERT INTO contract_documents (contract_id, version, file_name, file_path,
                                            access_role, is_current, uploaded_by)
            VALUES (%s, %s, %s, %s, %s, true, %s)
            RETURNING id
            """,
            (contract_id, version, file_name, file_path, access_role, user_id),
        )
        doc_id = cur.fetchone()["id"]
        write_audit(cur, user_id, contract_id, "UPLOAD_DOCUMENT", "DRAFT", "DRAFT",
                    detail={"document_id": doc_id, "version": version,
                            "file_name": file_name, "access_role": access_role})
        cur.execute(_DOCUMENT_SELECT + " WHERE d.id = %s", (doc_id,))
        return cur.fetchone()


def list_documents(contract_id: UUID, role: str) -> list[dict]:
    """Every version the caller's role may see, newest first. The role filter is applied here,
    in SQL, so a restricted document is never read for the wrong role."""
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            _DOCUMENT_SELECT + """
            WHERE d.contract_id = %s
              AND (d.access_role::text = 'ALL' OR d.access_role::text = %s)
            ORDER BY d.version DESC
            """,
            (contract_id, role),
        )
        return cur.fetchall()


def find_document(doc_id: UUID) -> Optional[dict]:
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_DOCUMENT_SELECT + " WHERE d.id = %s", (doc_id,))
        return cur.fetchone()