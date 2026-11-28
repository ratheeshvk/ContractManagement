"""Apply the schema (as ADMIN_DATABASE_URL) and seed data (as DATABASE_URL).

    python init_db.py

The database and roles must exist first: run sql/00_create_database.sql as a
superuser, or use `make db-setup` from the repository root.
"""

from pathlib import Path

from database import get_connection

SQL_DIR = Path(__file__).resolve().parent.parent / "sql"
STEPS = [
    ("ADMIN_DATABASE_URL", SQL_DIR / "projectschema.sql"),
    ("DATABASE_URL", SQL_DIR / "seed_data.sql"),
]


def main() -> None:
    for env_var, sql_file in STEPS:
        with get_connection(env_var, autocommit=True) as conn:
            conn.execute(sql_file.read_text())
        print(f"Applied {sql_file.name}.")


if __name__ == "__main__":
    main()
