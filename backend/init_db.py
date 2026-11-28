"""Load sql/projectschema.sql into the database from DATABASE_URL in .env.

    python init_db.py
"""

from pathlib import Path

from database import get_connection

SCHEMA_FILE = Path(__file__).resolve().parent.parent / "sql" / "projectschema.sql"


def main() -> None:
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(SCHEMA_FILE.read_text())
        conn.commit()
    print(f"Applied {SCHEMA_FILE.name}.")


if __name__ == "__main__":
    main()
