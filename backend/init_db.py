"""Apply the schema (as ADMIN_DATABASE_URL) and seed data (as DATABASE_URL).

    python init_db.py

The database and roles must exist first: run database/00_create_database.sql as a
superuser, or use `make db-setup` from the repository root.
"""

from pathlib import Path

from database import get_connection

SQL_DIR = Path(__file__).resolve().parent.parent / "database"
STEPS = [
    ("ADMIN_DATABASE_URL", SQL_DIR / "01_create_tables.sql"),
    ("ADMIN_DATABASE_URL", SQL_DIR / "02_create_indexes.sql"),
    ("ADMIN_DATABASE_URL", SQL_DIR / "03_grants.sql"),
    ("ADMIN_DATABASE_URL", SQL_DIR / "05_audit_log_created_index.sql"),
    ("DATABASE_URL", SQL_DIR / "04_sample_data.sql"),
]


def main() -> None:
    for env_var, sql_file in STEPS:
        with get_connection(env_var, autocommit=True) as conn:
            conn.execute(sql_file.read_text())
        print(f"Applied {sql_file.name}.")


if __name__ == "__main__":
    main()
