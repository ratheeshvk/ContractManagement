# Northstar Supplier CLM v1 — Solution Design

_As of Nov 27, 2026 · Rajesh Vagella_

Design for the v1 MVP: supplier contract approval with Procurement first, then Legal and Finance in parallel; child SOWs under an Active master agreement; and a dashboard with in-app notifications. Core application only — RAG, MCP and AI/LLM integration are out of scope for this build (phase 2).

## High-level architecture

Three tiers, run locally: a React app calls a FastAPI service, which is the only thing that reads or writes PostgreSQL and the document files.

```mermaid
flowchart TB
    subgraph UI[React + TypeScript - browser]
        D[Dashboard]
        CL[Contract list]
        DT[Detail + tracker]
        MA[My approvals]
        AV[Audit view]
    end

    subgraph API[FastAPI - Python]
        AUTH[Auth and role check]
        R[API routers: contracts, approvals, notifications, audit]
        WF[Workflow state machine]
        NS[Notification service]
        AS[Audit service]
        DS[Document service]
        REPO[Repositories: SQLAlchemy models, Pydantic schemas]
    end

    PG[(PostgreSQL: users, suppliers, contracts, contract_documents, approvals, notifications, audit_log)]
    FS[(Local file storage: contract documents)]

    UI -->|REST / JSON with bearer token| API
    REPO -->|SQL in one transaction per action| PG
    DS -->|files| FS
```

_Phase 2, out of scope: RAG, the MCP tool and AI/LLM features will call this same API with the user's token._

The workflow state machine is the core: every approve, reject, submit, revise and execute passes through it, and the audit service records each attempt.

| Component | Responsibility |
| --- | --- |
| React screens | Dashboard, contract list, contract detail with tracker (and children for a master), My approvals, audit view; buttons shown only when the API allows the action |
| API client | Sends the bearer token; shows API error messages as returned |
| Auth and role check | Mock login for seeded users; a FastAPI dependency resolves the caller and role on every request |
| API routers | Validate input with Pydantic and call the services |
| Workflow state machine | Checks status and role, chooses the approval path (master/standalone or child SOW), moves the contract, creates and updates approval rows; holds the child-limit check point (off in v1) |
| Notification service | Creates in-app notifications for assignments, decisions and ready-to-execute, in the same transaction as the action |
| Audit service | Writes one append-only row per attempt, allowed or denied |
| Document service | Stores files, versions them, enforces document access by role |
| Repositories | SQLAlchemy data access; one transaction per action; dashboard and tracker queries |
| PostgreSQL | System of record for contracts, approvals, notifications and audit |
| Local file storage | Uploaded document files, referenced from `contract_documents` |

## Database design

Seven PostgreSQL tables. A contract belongs to one supplier and one owner, may belong to a master contract, and has many document versions, approval rows, audit rows and notifications.

```mermaid
erDiagram
    SUPPLIERS ||--o{ CONTRACTS : "supplies"
    USERS ||--o{ CONTRACTS : "owns"
    CONTRACTS ||--o{ CONTRACTS : "master has child SOWs"
    CONTRACTS ||--o{ CONTRACT_DOCUMENTS : "has versions"
    CONTRACTS ||--o{ APPROVALS : "has steps"
    CONTRACTS ||--o{ AUDIT_LOG : "is audited"
    CONTRACTS ||--o{ NOTIFICATIONS : "triggers"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ APPROVALS : "assigned / decides"
    USERS ||--o{ AUDIT_LOG : "acts"
    USERS ||--o{ CONTRACT_DOCUMENTS : "uploads"

    USERS {
        uuid id PK
        string name
        string email UK
        enum role
    }
    SUPPLIERS {
        uuid id PK
        string name
        string category
        enum status
    }
    CONTRACTS {
        uuid id PK
        string contract_number UK
        enum contract_kind "STANDALONE, MASTER, CHILD"
        uuid parent_contract_id FK "CHILD only"
        uuid supplier_id FK
        uuid owner_id FK
        string title
        string contract_type
        numeric value_usd
        numeric value_ceiling_usd "masters, unused in v1"
        boolean changes_legal_terms "CHILD only"
        date start_date
        date end_date
        int notice_days
        boolean auto_renew
        enum status
        int round
        timestamp executed_at
        timestamp updated_at
    }
    CONTRACT_DOCUMENTS {
        uuid id PK
        uuid contract_id FK
        int version "unique per contract"
        string file_name
        string file_path
        enum access_role
        boolean is_current
        uuid uploaded_by FK
    }
    APPROVALS {
        uuid id PK
        uuid contract_id FK
        int round
        enum step
        enum approver_role
        enum decision
        string comment
        uuid assigned_to FK
        uuid decided_by FK
        timestamp created_at
        timestamp decided_at
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        uuid contract_id FK
        enum type
        string message
        boolean is_read
        timestamp read_at
        timestamp created_at
    }
    AUDIT_LOG {
        uuid id PK
        uuid contract_id FK
        uuid actor_id FK
        string action
        enum from_status
        enum to_status
        enum result "ALLOWED, DENIED"
        jsonb detail
        timestamp created_at "append-only"
    }
```

An approval row exists per step per round: each submit starts a new round, so a resubmitted contract gets fresh Pending rows while earlier decisions stay on record.

### Tables and key fields

| Table | Key fields | Notes |
| --- | --- | --- |
| users | id (uuid, PK), name, email (unique), role | role: REQUESTER, PROCUREMENT, LEGAL, FINANCE, AUDITOR; seeded, mock login |
| suppliers | id (PK), name, category, status | status: ACTIVE, INACTIVE |
| contracts | id (PK), contract_number (unique), contract_kind, parent_contract_id (FK contracts, nullable), supplier_id (FK), owner_id (FK users), title, contract_type, value_usd numeric(14,2), value_ceiling_usd numeric(14,2) nullable, changes_legal_terms, start_date, end_date, notice_days, auto_renew, status, round, executed_at, created_at, updated_at | contract_kind: STANDALONE, MASTER, CHILD; parent_contract_id set only for CHILD and must point to a MASTER (one level); changes_legal_terms used only for CHILD; value_ceiling_usd stored for future child limits, not enforced in v1; status: DRAFT, PROCUREMENT_REVIEW, LEGAL_FINANCE_REVIEW, APPROVED, ACTIVE, REJECTED; check end_date ≥ start_date |
| contract_documents | id (PK), contract_id (FK), version, file_name, file_path, access_role, is_current, uploaded_by (FK users), uploaded_at | unique (contract_id, version); one is_current per contract; access_role: ALL, LEGAL, FINANCE |
| approvals | id (PK), contract_id (FK), round, step, approver_role, decision, comment, assigned_to (FK users), decided_by (FK users), created_at, decided_at | step: PROCUREMENT, LEGAL, FINANCE; decision: PENDING, APPROVED, REJECTED; unique (contract_id, round, step); only the steps the path requires are created |
| audit_log | id (PK), contract_id (FK, nullable), actor_id (FK users), action, from_status, to_status, result, detail (jsonb), created_at | result: ALLOWED, DENIED; insert-only |
| notifications | id (PK), user_id (FK users), contract_id (FK contracts), type, message, is_read, created_at, read_at | type: STEP_ASSIGNED, STEP_APPROVED, STEP_REJECTED, READY_TO_EXECUTE; one row per recipient |

### Relationships

| From | To | Cardinality | Via |
| --- | --- | --- | --- |
| suppliers | contracts | 1 to many | contracts.supplier_id |
| users | contracts | 1 to many | contracts.owner_id |
| contracts (master) | contracts (child) | 1 to many, one level | contracts.parent_contract_id |
| contracts | contract_documents | 1 to many | contract_documents.contract_id |
| contracts | approvals | 1 to many (2 or 3 per round) | approvals.contract_id |
| contracts | audit_log | 1 to many | audit_log.contract_id |
| contracts | notifications | 1 to many | notifications.contract_id |
| users | notifications | 1 to many | notifications.user_id |
| users | approvals | 1 to many | assigned_to, decided_by |
| users | audit_log | 1 to many | audit_log.actor_id |

Indexes: contracts(status), contracts(supplier_id), contracts(parent_contract_id), approvals(assigned_to, decision), audit_log(contract_id, created_at), notifications(user_id, is_read, created_at).

Future child limits need no schema change: a child's end date can be checked against the master's end_date, and the sum of children's value_usd against the master's value_ceiling_usd.

## Database setup runbook (US-00)

Anyone can go from a fresh clone of the GitHub repository to a migrated, seeded local PostgreSQL database by following these steps in order. Commands are for macOS/Linux; Windows PowerShell differences are noted.

### Prerequisites

| Tool | Version | Check it |
| --- | --- | --- |
| Git | any recent | `git --version` |
| Docker Desktop (or Docker Engine with Compose v2) | Compose v2.17 or later (for `--wait`) | `docker compose version` |
| Python | 3.11 or later | `python --version` (`python3` on some Macs) |
| make (optional) | built into macOS/Linux; on Windows use the plain commands | `make --version` |
| Free port | 5432 (or set another in `.env`) | `docker ps` shows nothing else on 5432 |

### Repository layout (database parts)

```text
clm-approvals/
├── docker-compose.yml
├── .env.example
├── .gitattributes            # keeps *.sh files with LF line endings
├── Makefile
├── db/
│   └── init/01_create_app_user.sh
├── storage/                  # placeholder document files (git-ignored except .gitkeep)
└── backend/
    ├── requirements.txt
    ├── alembic.ini
    ├── alembic/
    │   ├── env.py
    │   └── versions/0001_initial_schema.py
    ├── app/
    │   ├── db.py                 # engine and session from DATABASE_URL
    │   ├── models.py             # SQLAlchemy models: the single schema definition
    │   └── seed.py               # idempotent seed data
    └── tests/test_db_setup.py
```

### Step 1 — Clone the repository

```bash
git clone [GitHub repo URL] clm-approvals
cd clm-approvals
```

### Step 2 — Create your environment file

```bash
cp .env.example .env
```

Windows PowerShell: `Copy-Item .env.example .env`. The committed `.env.example` holds local-only values; never commit `.env`.

```text
POSTGRES_DB=clm
POSTGRES_USER=clm_admin
POSTGRES_PASSWORD=change-me-locally
APP_DB_USER=clm_app
APP_DB_PASSWORD=change-me-too
POSTGRES_PORT=5432
ADMIN_DATABASE_URL=postgresql+psycopg://clm_admin:change-me-locally@localhost:5432/clm
DATABASE_URL=postgresql+psycopg://clm_app:change-me-too@localhost:5432/clm
```

Two database users are used on purpose: migrations run as `clm_admin`, which owns the tables; the application and seed run as `clm_app`, which cannot UPDATE or DELETE `audit_log`.

### Step 3 — Start PostgreSQL

```bash
docker compose up -d --wait db
docker compose ps
```

`--wait` returns once the health check passes; `docker compose ps` should show `clm-db` as healthy. The compose file:

```yaml
services:
  db:
    image: postgres:16
    container_name: clm-db
    env_file: .env
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - clm_pgdata:/var/lib/postgresql/data
      - ./db/init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  clm_pgdata:
```

On the first start of an empty volume, Postgres runs `db/init/01_create_app_user.sh`, which creates the application user:

```bash
#!/bin/bash
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE ROLE ${APP_DB_USER} LOGIN PASSWORD '${APP_DB_PASSWORD}';
  GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO ${APP_DB_USER};
  GRANT USAGE ON SCHEMA public TO ${APP_DB_USER};
EOSQL
```

### Step 4 — Create the Python environment

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Windows PowerShell: activate with `.venv\Scripts\Activate.ps1`. The database part of `requirements.txt`: `sqlalchemy>=2.0`, `alembic`, `psycopg[binary]`, `python-dotenv`, `pytest`.

### Step 5 — Run the migrations

```bash
alembic upgrade head
```

`alembic/env.py` loads `.env` from the repository root and connects with `ADMIN_DATABASE_URL`. Migration `0001_initial_schema` creates:

- the enums: role, contract_kind, contract_status, approval_step, decision, access_role, audit_result, notification_type;
- the seven tables with primary and foreign keys;
- unique constraints: contracts(contract_number), contract_documents(contract_id, version), approvals(contract_id, round, step);
- checks: end_date ≥ start_date; parent_contract_id set only when contract_kind = CHILD;
- indexes as listed under Database design;
- grants for `APP_DB_USER`: SELECT, INSERT, UPDATE, DELETE on all tables except `audit_log`, which gets SELECT and INSERT only; USAGE on sequences.

### Step 6 — Load the seed data

```bash
python -m app.seed
```

The seed connects with `DATABASE_URL` (the application user) and inserts with `ON CONFLICT DO NOTHING` on natural keys (email, supplier name, contract_number), so running it twice adds nothing. It loads:

| Data | Rows | Details |
| --- | --- | --- |
| users | 6 | requester1@northstar.test, requester2@northstar.test, procurement@northstar.test, legal@northstar.test, finance@northstar.test, auditor@northstar.test |
| suppliers | 5 | Synthetic names, all ACTIVE |
| contracts | about 8 | One in each status (DRAFT, PROCUREMENT_REVIEW, LEGAL_FINANCE_REVIEW, APPROVED, ACTIVE, REJECTED), plus an ACTIVE master with one child SOW in review |
| approvals | per contract | Rows that match each contract's status and round |
| notifications | a few | Unread items for the Requester and approvers |
| contract_documents | 1 per contract | Placeholder files written to `storage/` |

### Step 7 — Verify the setup

```bash
docker compose exec db psql -U clm_admin -d clm -c "\dt"
docker compose exec db psql -U clm_admin -d clm -c "SELECT role, count(*) FROM users GROUP BY role;"
pytest tests/test_db_setup.py -q
```

Expected: eight tables (the seven above plus `alembic_version`), one or two users per role, and all setup tests passing. If you changed `POSTGRES_USER` or `POSTGRES_DB` in `.env`, use your values after `-U` and `-d`.

`tests/test_db_setup.py` checks that:

- every table and enum exists;
- an end date before the start date is rejected;
- a duplicate step in the same round is rejected;
- a parent_contract_id on a non-child contract is rejected;
- the application user cannot UPDATE or DELETE `audit_log`;
- seed counts match the table above, and a second seed run adds no rows.

### Step 8 — Reset to a clean database (any time)

```bash
docker compose down -v
docker compose up -d --wait db
cd backend && alembic upgrade head && python -m app.seed
```

`-v` deletes the data volume, so everything is rebuilt, including the application user.

### Make shortcuts (macOS/Linux)

Run these from the repository root with the virtual environment active:

```makefile
.PHONY: db-up db-migrate db-seed db-setup db-reset db-test

db-up:
	docker compose up -d --wait db

db-migrate:
	cd backend && alembic upgrade head

db-seed:
	cd backend && python -m app.seed

db-setup: db-up db-migrate db-seed

db-reset:
	docker compose down -v
	$(MAKE) db-setup

db-test:
	cd backend && pytest tests/test_db_setup.py -q
```

After steps 1, 2 and 4, a new developer needs only `make db-setup` and then `make db-test`.

### Changing the schema later

```bash
cd backend
alembic revision --autogenerate -m "short description"
alembic upgrade head
```

- Review the generated file before committing; autogenerate can miss enum changes and check constraints.
- Add grants for any new table to `APP_DB_USER` in the same migration.
- Never edit a migration that is already merged; add a new one.

### Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `port is already allocated` on start | Another Postgres uses 5432 | Set `POSTGRES_PORT=5433` in `.env` and change the port in both URLs |
| `password authentication failed` | `.env` changed after the first start; the init script runs only on an empty volume | Run Step 8 (reset) |
| `role "clm_app" does not exist` | Init script did not run (existing volume, or Windows CRLF line endings) | Confirm `.gitattributes` has `*.sh text eol=lf`, re-clone or fix endings, then Step 8 |
| `ModuleNotFoundError: app` | Command run outside `backend/` or venv inactive | `cd backend` and activate `.venv` |
| `Can't locate revision` from Alembic | Switched to a branch with different migrations | Run Step 8 on the current branch |
| `permission denied for table audit_log` on UPDATE | Expected: audit is append-only | None; insert a new audit row instead |

### Done when

A team member who has never run the project clones the repository, follows Steps 1–7 without help, and `pytest tests/test_db_setup.py` passes.

## API design

A JSON REST API under `/api`. Every call carries a bearer token from a mock login; the server reads the caller's role from it and checks every action against the role and the contract's status.

### Endpoints

| Method | Endpoint | Who | Purpose |
| --- | --- | --- | --- |
| POST | /api/auth/login | Anyone | Mock login with a seeded user; returns a token and role |
| GET | /api/me | Signed in | Current user and role |
| GET | /api/dashboard | Signed in | Count tiles by status, My pending approvals, recent contracts, unread count |
| GET | /api/notifications?unread= | Signed in | The caller's notifications, newest first |
| POST | /api/notifications/{id}/read | Recipient | Mark one notification read |
| POST | /api/notifications/read-all | Signed in | Mark all of the caller's notifications read |
| GET | /api/suppliers | Signed in | List suppliers |
| POST | /api/suppliers | Procurement | Add a supplier |
| POST | /api/contracts | Requester | Create a STANDALONE or MASTER contract in Draft |
| POST | /api/contracts/{id}/children | Requester | Create a CHILD SOW in Draft under an Active master |
| GET | /api/contracts/{id}/children | Signed in | A master's children with status, holder and approvals summary |
| GET | /api/contracts?status=&kind=&parent_id=&supplier_id= | Signed in | List contracts with status and current holder |
| GET | /api/contracts/{id} | Signed in | Contract details, including parent for a child |
| PUT | /api/contracts/{id} | Owner | Update a Draft |
| DELETE | /api/contracts/{id} | Owner | Delete a Draft that was never submitted (a master with children cannot be deleted) |
| POST | /api/contracts/{id}/documents | Owner | Upload a new version (multipart); becomes current |
| GET | /api/contracts/{id}/documents | Signed in | Versions the caller's role may see |
| GET | /api/documents/{doc_id}/download | Signed in | Download, if the role may see it |
| POST | /api/contracts/{id}/submit | Owner | Draft → Procurement Review |
| POST | /api/contracts/{id}/approve | Procurement, Legal, Finance | Approve the caller's Pending step |
| POST | /api/contracts/{id}/reject | Procurement, Legal, Finance | Reject the caller's Pending step with a comment |
| POST | /api/contracts/{id}/revise | Owner | Rejected → Draft |
| POST | /api/contracts/{id}/execute | Procurement | Approved → Active |
| GET | /api/contracts/{id}/tracker | Signed in | Status, current holders, approvals of the current round, and children for a master |
| GET | /api/approvals/pending | Approvers | Steps waiting on the caller, oldest first |
| GET | /api/contracts/{id}/audit | Owner, Auditor | Audit trail for one contract |
| GET | /api/audit?from=&to=&result= | Auditor | Audit search |

### Request and response examples

Create a contract — `POST /api/contracts`

```json
{
  "contract_kind": "MASTER",
  "supplier_id": "7b1e…",
  "title": "Apex Managed Services master agreement",
  "contract_type": "MANAGED_SERVICES",
  "value_usd": 250000,
  "value_ceiling_usd": null,
  "start_date": "2027-01-01",
  "end_date": "2027-12-31",
  "notice_days": 60,
  "auto_renew": true
}
```

Response `201 Created`

```json
{
  "id": "c42a…",
  "contract_number": "NS-1042",
  "status": "DRAFT",
  "owner": { "id": "u01…", "name": "Requester User" },
  "created_at": "2026-11-28T15:02:11Z"
}
```

Reject a step — `POST /api/contracts/{id}/reject`

```json
{ "comment": "Liability cap missing in section 9" }
```

Response `200 OK` (approve returns the same shape)

```json
{
  "id": "c42a…",
  "status": "REJECTED",
  "step": "LEGAL",
  "decision": "REJECTED",
  "decided_at": "2026-12-01T16:02:00Z"
}
```

Tracker — `GET /api/contracts/{id}/tracker`

```json
{
  "id": "c42a…",
  "contract_number": "NS-1042",
  "contract_kind": "MASTER",
  "status": "ACTIVE",
  "round": 1,
  "with": [],
  "approvals": [
    { "step": "PROCUREMENT", "decision": "APPROVED", "by": "Dana Lee", "at": "2026-11-30T10:14:00Z" },
    { "step": "LEGAL", "decision": "APPROVED", "by": "Ravi Kumar", "at": "2026-12-03T11:20:00Z" },
    { "step": "FINANCE", "decision": "APPROVED", "by": "Maria Chen", "at": "2026-12-02T09:30:00Z" }
  ],
  "children": [
    {
      "id": "d91f…",
      "contract_number": "NS-1042-01",
      "title": "Q1 network support SOW",
      "status": "LEGAL_FINANCE_REVIEW",
      "with": [ { "step": "FINANCE", "user": "Maria Chen" } ],
      "approvals": [
        { "step": "PROCUREMENT", "decision": "APPROVED" },
        { "step": "FINANCE", "decision": "PENDING" }
      ]
    }
  ]
}
```

Create a child SOW — `POST /api/contracts/{master_id}/children`

```json
{
  "title": "Q1 network support SOW",
  "value_usd": 40000,
  "start_date": "2027-01-15",
  "end_date": "2027-03-31",
  "changes_legal_terms": false
}
```

Response `201 Created` returns the child with `contract_kind: "CHILD"`, `parent_contract_id` and `status: "DRAFT"`. The supplier is taken from the master. If the master is not Active, the response is `409` with code `MASTER_NOT_ACTIVE`; under a child, `409` with `CHILD_CANNOT_HAVE_CHILDREN`.

Dashboard — `GET /api/dashboard`

```json
{
  "unread_notifications": 3,
  "counts_by_status": { "DRAFT": 2, "PROCUREMENT_REVIEW": 1, "LEGAL_FINANCE_REVIEW": 2, "APPROVED": 1, "ACTIVE": 4, "REJECTED": 1 },
  "my_pending": [ { "contract_id": "d91f…", "contract_number": "NS-1042-01", "step": "FINANCE", "waiting_days": 1 } ],
  "recent_contracts": [ { "contract_id": "c42a…", "status": "ACTIVE", "updated_at": "2026-12-04T08:00:00Z" } ]
}
```

Notifications — `GET /api/notifications?unread=true`

```json
[
  {
    "id": "n77…",
    "type": "STEP_REJECTED",
    "contract_id": "c55b…",
    "message": "Legal rejected NS-1050: Liability cap missing in section 9",
    "is_read": false,
    "created_at": "2026-12-01T16:02:00Z"
  }
]
```

Error shape (all errors)

```json
{ "error": { "code": "ROLE_NOT_ALLOWED", "message": "Legal cannot decide the Finance step", "status": 403 } }
```

| Status | When |
| --- | --- |
| 400 | Invalid input, such as an end date before the start date or a reject without a comment |
| 401 | Missing or invalid token |
| 403 | Role not allowed, or document not visible to the role |
| 404 | Contract or document not found |
| 409 | Action not valid for the current status, or the contract changed since it was read |

## Story-to-design traceability

Every v1 user story (US-01 to US-16, from the business case) maps to at least one screen, endpoint and table; every endpoint except supplier creation serves a story. US-00 is covered by the Database setup runbook above.

| Story | Screen | API endpoints | Tables written / read | Key error responses |
| --- | --- | --- | --- | --- |
| US-01 Create a contract request | Contract list → New contract | POST /api/contracts; PUT /api/contracts/{id}; DELETE /api/contracts/{id}; GET /api/suppliers | contracts, audit_log / suppliers | 400 missing field or end date before start; 409 edit or delete when not Draft |
| US-02 Upload and version documents | Detail | POST /api/contracts/{id}/documents; GET /api/contracts/{id}/documents; GET /api/documents/{doc_id}/download | contract_documents, audit_log | 403 document not visible to the role |
| US-03 Submit for approval | Detail | POST /api/contracts/{id}/submit | contracts, approvals, notifications, audit_log | 400 no current document; 409 not Draft |
| US-04 Procurement review | My approvals, Detail | GET /api/approvals/pending; POST /api/contracts/{id}/approve; POST /api/contracts/{id}/reject | approvals, contracts, notifications, audit_log | 400 reject without comment; 403 not Procurement |
| US-05 Parallel Legal and Finance review | My approvals, Detail | POST /api/contracts/{id}/approve; POST /api/contracts/{id}/reject | approvals, contracts, notifications, audit_log | 403 other function's step; 409 step already decided |
| US-06 Reject, revise, resubmit | Detail | POST /api/contracts/{id}/reject; POST /api/contracts/{id}/revise; POST /api/contracts/{id}/submit | contracts (round), approvals, notifications, audit_log | 409 approve a Rejected contract; 403 revise by non-owner |
| US-07 Mark Executed | Detail | POST /api/contracts/{id}/execute | contracts, audit_log | 409 not Approved; 403 not Procurement |
| US-08 Contract tracker | Detail + tracker; Contract list | GET /api/contracts/{id}/tracker; GET /api/contracts?status=; GET /api/contracts/{id} | reads contracts, approvals, users | 404 not found or not visible |
| US-09 My pending approvals | My approvals; Dashboard | GET /api/approvals/pending | reads approvals, contracts | 403 non-approver role |
| US-10 Role-based control | All screens | POST /api/auth/login; GET /api/me; the auth and role check on every endpoint | users, audit_log (DENIED rows) | 401 no token; 403 wrong role; 409 wrong status |
| US-11 Audit trail | Audit view | GET /api/contracts/{id}/audit; GET /api/audit | reads audit_log | 403 not Owner or Auditor |
| US-12 Dashboard | Dashboard | GET /api/dashboard | reads contracts, approvals, notifications | 401 no token |
| US-13 Notifications | Dashboard | GET /api/notifications; POST /api/notifications/{id}/read; POST /api/notifications/read-all (rows created by submit, approve, reject) | notifications | 403 marking another user's notification |
| US-14 Create a child SOW | Master detail → New SOW | POST /api/contracts/{id}/children | contracts (contract_kind, parent_contract_id, changes_legal_terms), audit_log | 409 MASTER_NOT_ACTIVE; 409 CHILD_CANNOT_HAVE_CHILDREN |
| US-15 Child SOW approval path | My approvals, Detail | POST /api/contracts/{id}/submit; /approve; /reject (the workflow chooses the path) | approvals (Finance only, or Legal and Finance), contracts, notifications, audit_log | 403 Legal on a standard child (no Legal step exists) |
| US-16 Master's children | Detail + tracker (master) | GET /api/contracts/{id}/children; GET /api/contracts/{id}/tracker (children array) | reads contracts, approvals | 404 not a master |

**Gap to decide:** `POST /api/suppliers` has no story. Either keep suppliers seed-only for the demo and drop the endpoint, or add a small story (Procurement adds a supplier).

## Design rules

The server owns every rule; the React app only shows what the API allows.

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PROCUREMENT_REVIEW: submit (owner)
    PROCUREMENT_REVIEW --> LEGAL_FINANCE_REVIEW: approve (Procurement)
    PROCUREMENT_REVIEW --> REJECTED: reject
    LEGAL_FINANCE_REVIEW --> APPROVED: all required steps approved
    LEGAL_FINANCE_REVIEW --> REJECTED: any reject
    REJECTED --> DRAFT: revise (owner)
    APPROVED --> ACTIVE: execute (Procurement)
```

| Action | Allowed from status | Allowed role | Result and notifications |
| --- | --- | --- | --- |
| create child | Master is ACTIVE and is a MASTER | Requester | CHILD in DRAFT, linked to the master; child-limit check runs (passes in v1) |
| submit | DRAFT (with a current document) | Owner | PROCUREMENT_REVIEW; Procurement row PENDING; Procurement notified |
| approve (Procurement) | PROCUREMENT_REVIEW | Procurement | LEGAL_FINANCE_REVIEW; Legal and Finance rows for a master, standalone, or child that changes legal terms; Finance row only for other children; assignees and Requester notified |
| approve (Legal or Finance) | LEGAL_FINANCE_REVIEW | Legal or Finance, own step only | APPROVED once every required row is approved; Requester notified of each approval; Procurement notified ready to execute |
| reject | PROCUREMENT_REVIEW or LEGAL_FINANCE_REVIEW | Reviewer of the pending step | REJECTED; comment required; Requester notified with the reason |
| revise | REJECTED | Owner | DRAFT; next submit starts a new round |
| execute | APPROVED | Procurement | ACTIVE; executed_at recorded |

The status `LEGAL_FINANCE_REVIEW` holds whichever of the Legal and Finance steps the path requires; for a standard child SOW that is the Finance step alone.

- **One transaction per action.** The approval rows, contract status, notifications and audit row are written together, with the contract row locked (`SELECT … FOR UPDATE`), so near-simultaneous Legal and Finance decisions can't leave a wrong status.
- **Audit everything.** Every attempt, allowed or denied, writes one `audit_log` row. The table is append-only.
- **Notifications by rule.** The notification service decides recipients from the event; a named assignee gets it, otherwise every user in the role.
- **Documents by role.** A document's `access_role` is checked on list and download, not only hidden in the UI.
- **Submitted is an event, not a status.** Submit moves Draft straight to Procurement Review; the audit trail records the submit.
- **Child limits ready, not on.** The workflow service calls one child-limit check when a child is created or submitted. In v1 it always passes; later it checks the child's end date against the master and the children's total value against `value_ceiling_usd`.

### Phase 2: out of scope for this build

RAG over authorized documents (pgvector), the read-only MCP tool, and AI features are added after the core application works. They will call the same API with the user's token, so they inherit the same role checks and cannot approve, reject, submit or execute.
