# Northstar Supplier CLM v1 — Implementation Plan

_As of Nov 28, 2026 · Rajesh Vagella_

This is the single build reference for v1. It brings together the user stories (`02-business-case-user-stories.md`) and the solution design (`03-solution-design.md`) so a developer — or Claude Code — can build any story from this file alone. Where this file and the other docs differ, this file wins for implementation detail.

**In scope (v1):** approval workflow (Procurement, then Legal + Finance in parallel), master and child SOWs, dashboard with in-app notifications, tracker, role-based access, audit trail.
**Out of scope:** renewals (v2); AI, RAG and MCP (phase 2); child limits (designed for, not enforced); email; e-signature; production deployment.

---

## Contents

1. How to use this plan
2. How the team stays independent
3. Tech stack and conventions
4. Domain reference (enums, tables, state machine, rules)
5. API reference (every endpoint, request and response)
6. Seed data
7. Wave 0 — Foundation (US-00, F-01)
8. Wave 1 — User stories US-01 to US-16
9. Assignment, shared files and merge rules
10. Wave 2 — Integration, verification and demo
11. Definition of done, cut list, after v1

---

## 1. How to use this plan

**For a developer:** take a story card from section 8, create the branch named on the card, build only the files listed under "Owns", and make the listed tests pass.

**For Claude Code:** open the repository with this file at `docs/04-implementation-plan.md` and use a prompt like this:

```text
Read docs/04-implementation-plan.md, sections 3 to 6, then the card for <US-XX>.
Implement <US-XX> exactly as specified:
- create or change only the files listed under "Owns" for this story;
- use the shared helpers from Wave 0 (auth, errors, audit, notifications, workflow_core) and do not edit them;
- use the request and response schemas from section 5 without renaming fields;
- write the tests listed on the card under backend/tests/ and make them pass with `make test`;
- for the frontend part, add fixtures under frontend/src/mocks/ and make the screen work with VITE_USE_MOCKS=true.
Stop and tell me if a shared file needs to change.
```

Build Wave 0 first (section 7). Every Wave 1 story assumes Wave 0 is merged.

---

## 2. How the team stays independent

| Rule | What it means in practice |
| --- | --- |
| **Foundation first, once** | Wave 0 builds everything stories share: schema, seed, auth, errors, audit, notifications helper, workflow helpers, frozen API schemas, frontend shell. After it merges, no story waits on another. |
| **Seed every starting state** | The seed has a contract in every status a story needs (section 6). US-05 starts from a seeded contract already in Legal and Finance Review; it does not need US-04's code to run. |
| **Contract-first API** | Pydantic request and response models for every endpoint (section 5) are written in Wave 0 and frozen. Backend and frontend build against the same shapes in parallel. |
| **Frontend uses fixtures until the API lands** | Each screen ships with JSON fixtures that match the frozen schemas; `VITE_USE_MOCKS=true` turns them on. |
| **Own your files** | Each story adds its own router, service module, test file, components and fixtures. Shared files are frozen after Wave 0 (section 9). |
| **Any merge order works** | Routers are auto-registered and frontend routes are appended one line each. |

```mermaid
flowchart LR
    W0[Wave 0<br/>US-00 + F-01 Foundation<br/>merge first] --> W1
    subgraph W1[Wave 1 - all in parallel]
        A[US-01..US-03<br/>Intake]
        B[US-04..US-07<br/>Approval]
        C[US-08..US-11<br/>Visibility and control]
        D[US-12, US-13<br/>Dashboard]
        E[US-14..US-16<br/>Master and child]
    end
    W1 --> W2[Wave 2<br/>End-to-end tests and demo]
```

---

## 3. Tech stack and conventions

### Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18 + TypeScript, Vite, React Router; `fetch` client with bearer token; `openapi-typescript` for types |
| Backend | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (sync, psycopg 3), Alembic |
| Auth | Mock login for seeded users; JWT (PyJWT, HS256), claims `sub` (user id), `role`, `name`; 8-hour expiry; secret `JWT_SECRET` in `.env` |
| Database | PostgreSQL 16 in Docker Compose |
| Files | Local `storage/{contract_id}/v{version}_{file_name}` |
| Tests | pytest + FastAPI TestClient against the seeded database; optional Vitest for frontend |

### Repository layout

```text
clm-approvals/
├── docs/                          # 01–04 Markdown docs
├── docker-compose.yml
├── .env.example
├── .gitattributes                 # *.sh text eol=lf
├── .gitignore                     # .env, .venv/, node_modules/, storage/* (keep .gitkeep)
├── Makefile
├── README.md
├── db/init/01_create_app_user.sh
├── storage/.gitkeep
├── backend/
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/env.py
│   ├── alembic/versions/0001_initial_schema.py
│   ├── app/
│   │   ├── main.py                # creates app, auto-registers app/routers/*
│   │   ├── config.py              # settings from .env
│   │   ├── db.py                  # engine, SessionLocal, get_session dependency
│   │   ├── models.py              # SQLAlchemy models (single schema definition)
│   │   ├── auth.py                # login, get_current_user, require_role
│   │   ├── errors.py              # AppError, error codes, handlers
│   │   ├── schemas/               # Pydantic models, one module per area
│   │   ├── routers/               # one module per story
│   │   ├── services/              # audit.py, notifications.py, workflow_core.py, visibility.py + story services
│   │   └── seed.py
│   └── tests/
│       ├── conftest.py
│       ├── test_db_setup.py
│       └── test_usXX_*.py         # one file per story
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── routes.tsx             # append one line per page
        ├── app/                   # layout, nav, auth context
        ├── api/client.ts          # fetch wrapper, token, error banner, mock switch
        ├── api/types.ts           # generated from OpenAPI
        ├── mocks/                 # usXX.json fixtures
        ├── pages/
        └── components/
```

### Conventions

- **Branches:** `feature/us-XX-short-name`; one pull request per story; one reviewer; `main` protected.
- **Commits:** start with the story id, e.g. `US-04: approve and reject endpoints`.
- **Python:** routers stay thin (validate, call a service, return a schema); services take `session` and `user` explicitly; all workflow writes happen inside one transaction.
- **IDs:** UUIDs everywhere; human-facing `contract_number` (`NS-1042`, child `NS-1042-01`).
- **Times:** `timestamptz`, stored and returned in UTC ISO 8601.
- **Money:** `numeric(14,2)`, returned as a number.
- **Enums:** UPPER_SNAKE strings in the database and API.
- **No pagination in v1:** list endpoints return at most 200 rows, newest `updated_at` first unless stated.

### Environment (`.env.example`)

```text
POSTGRES_DB=clm
POSTGRES_USER=clm_admin
POSTGRES_PASSWORD=change-me-locally
APP_DB_USER=clm_app
APP_DB_PASSWORD=change-me-too
POSTGRES_PORT=5432
ADMIN_DATABASE_URL=postgresql+psycopg://clm_admin:change-me-locally@localhost:5432/clm
DATABASE_URL=postgresql+psycopg://clm_app:change-me-too@localhost:5432/clm
JWT_SECRET=local-dev-only-change-me
STORAGE_DIR=../storage
VITE_API_URL=http://localhost:8000
VITE_USE_MOCKS=true
```

### Run commands

| Command | Does |
| --- | --- |
| `make db-setup` | Start Postgres, migrate, seed |
| `make db-reset` | Drop volume and rebuild everything |
| `make api` | `cd backend && uvicorn app.main:app --reload --port 8000` |
| `make web` | `cd frontend && npm run dev` (port 5173) |
| `make test` | `cd backend && pytest -q` |
| `make types` | `cd frontend && npx openapi-typescript http://localhost:8000/openapi.json -o src/api/types.ts` |

---

## 4. Domain reference

### Enums

| Enum | Values |
| --- | --- |
| `role` | REQUESTER, PROCUREMENT, LEGAL, FINANCE, AUDITOR |
| `supplier_status` | ACTIVE, INACTIVE |
| `contract_kind` | STANDALONE, MASTER, CHILD |
| `contract_status` | DRAFT, PROCUREMENT_REVIEW, LEGAL_FINANCE_REVIEW, APPROVED, ACTIVE, REJECTED |
| `approval_step` | PROCUREMENT, LEGAL, FINANCE |
| `decision` | PENDING, APPROVED, REJECTED |
| `access_role` | ALL, LEGAL, FINANCE |
| `audit_result` | ALLOWED, DENIED |
| `notification_type` | STEP_ASSIGNED, STEP_APPROVED, STEP_REJECTED, READY_TO_EXECUTE |

### Tables

All `id` columns are `uuid` primary keys with `default gen_random_uuid()`. `created_at` and `updated_at` are `timestamptz not null default now()`.

**users**

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| name | text | not null |
| email | text | not null, unique |
| role | role | not null |
| created_at | timestamptz | |

**suppliers**

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| name | text | not null, unique |
| category | text | not null |
| status | supplier_status | not null, default ACTIVE |
| created_at | timestamptz | |

**contracts**

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| contract_number | text | not null, unique |
| contract_kind | contract_kind | not null, default STANDALONE |
| parent_contract_id | uuid | FK contracts.id, null unless CHILD |
| supplier_id | uuid | FK suppliers.id, not null |
| owner_id | uuid | FK users.id, not null |
| title | text | not null |
| contract_type | text | not null (e.g. MANAGED_SERVICES, SOFTWARE, CONSULTING, EQUIPMENT, INFRASTRUCTURE) |
| value_usd | numeric(14,2) | not null, ≥ 0 |
| value_ceiling_usd | numeric(14,2) | null; MASTER only; not enforced in v1 |
| changes_legal_terms | boolean | not null, default false; meaningful for CHILD only |
| start_date | date | not null |
| end_date | date | not null |
| notice_days | integer | null (stored for v2) |
| auto_renew | boolean | not null, default false (stored for v2) |
| status | contract_status | not null, default DRAFT |
| round | integer | not null, default 0 |
| executed_at | timestamptz | null |
| created_at, updated_at | timestamptz | |

Constraints: `check (end_date >= start_date)`; `check ((contract_kind = 'CHILD') = (parent_contract_id is not null))`. One-level rule (parent must be MASTER) is enforced in the service. Indexes: `status`, `supplier_id`, `parent_contract_id`, `owner_id`.

Contract numbers: masters and standalone use sequence `contract_number_seq` starting at 1100 (`NS-1100`, `NS-1101`…; seed uses NS-1001–NS-1009). Children use the parent number plus a two-digit counter (`NS-1008-02`).

**contract_documents**

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| contract_id | uuid | FK contracts.id, not null |
| version | integer | not null; unique (contract_id, version) |
| file_name | text | not null |
| file_path | text | not null |
| access_role | access_role | not null, default ALL |
| is_current | boolean | not null; at most one true per contract (partial unique index `where is_current`) |
| uploaded_by | uuid | FK users.id, not null |
| uploaded_at | timestamptz | not null, default now() |

**approvals**

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| contract_id | uuid | FK contracts.id, not null |
| round | integer | not null |
| step | approval_step | not null; unique (contract_id, round, step) |
| approver_role | role | not null (PROCUREMENT, LEGAL or FINANCE) |
| decision | decision | not null, default PENDING |
| comment | text | required when decision = REJECTED (`check`) |
| assigned_to | uuid | FK users.id, null = whole role |
| decided_by | uuid | FK users.id, null until decided |
| created_at | timestamptz | |
| decided_at | timestamptz | null |

Index: `(assigned_to, decision)`, `(approver_role, decision)`.

**audit_log** (insert-only for the app user)

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| contract_id | uuid | FK contracts.id, null for non-contract actions (login) |
| actor_id | uuid | FK users.id, not null |
| action | text | see audit actions |
| from_status | contract_status | null |
| to_status | contract_status | null |
| result | audit_result | not null |
| detail | jsonb | null (e.g. error code, step, comment) |
| created_at | timestamptz | |

Index: `(contract_id, created_at)`.

**notifications**

| Column | Type | Rules |
| --- | --- | --- |
| id | uuid | PK |
| user_id | uuid | FK users.id, not null |
| contract_id | uuid | FK contracts.id, not null |
| type | notification_type | not null |
| message | text | not null |
| is_read | boolean | not null, default false |
| read_at | timestamptz | null |
| created_at | timestamptz | |

Index: `(user_id, is_read, created_at)`.

**Grants (migration 0001):** app user gets SELECT, INSERT, UPDATE, DELETE on all tables except `audit_log` (SELECT, INSERT only), plus USAGE on sequences.

### State machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PROCUREMENT_REVIEW: submit (owner, needs current document)
    PROCUREMENT_REVIEW --> LEGAL_FINANCE_REVIEW: approve (Procurement)
    PROCUREMENT_REVIEW --> REJECTED: reject (Procurement, comment)
    LEGAL_FINANCE_REVIEW --> APPROVED: every required step approved
    LEGAL_FINANCE_REVIEW --> REJECTED: any reject (comment)
    REJECTED --> DRAFT: revise (owner)
    APPROVED --> ACTIVE: execute (Procurement)
```

| Action | From status | Who | Effect | Notifications | Audit action |
| --- | --- | --- | --- | --- | --- |
| create | — | REQUESTER | DRAFT, round 0 | — | CREATE |
| create child | parent is MASTER and ACTIVE | REQUESTER | CHILD in DRAFT, supplier from parent; `check_child_limits` (passes) | — | CREATE_CHILD |
| update / delete | DRAFT | owner | update fields / delete (never submitted: round 0; master with children cannot be deleted) | — | UPDATE / DELETE |
| upload document | DRAFT | owner | new version, becomes current | — | UPLOAD_DOCUMENT |
| submit | DRAFT with current document | owner | → PROCUREMENT_REVIEW; round + 1; PROCUREMENT row PENDING | STEP_ASSIGNED to Procurement | SUBMIT |
| approve (Procurement) | PROCUREMENT_REVIEW | PROCUREMENT | row APPROVED; → LEGAL_FINANCE_REVIEW; insert rows for `required_steps` | STEP_ASSIGNED to each new step; STEP_APPROVED to owner | APPROVE |
| approve (Legal/Finance) | LEGAL_FINANCE_REVIEW | role of that pending step | row APPROVED; if all required rows APPROVED → APPROVED | STEP_APPROVED to owner; READY_TO_EXECUTE to Procurement when APPROVED | APPROVE |
| reject | PROCUREMENT_REVIEW or LEGAL_FINANCE_REVIEW | role of a pending step | row REJECTED with comment; → REJECTED (other pending rows stay PENDING and are ignored) | STEP_REJECTED to owner, with reason | REJECT |
| revise | REJECTED | owner | → DRAFT | — | REVISE |
| execute | APPROVED | PROCUREMENT | → ACTIVE; executed_at = now | — | EXECUTE |

Every refused attempt writes an audit row with `result = DENIED`, the same action name, and `detail.code` set to the error code.

### Business rules

- **`required_steps(contract)`** (after Procurement): MASTER or STANDALONE → [LEGAL, FINANCE]; CHILD → [FINANCE], plus LEGAL if `changes_legal_terms`.
- **Current round:** the approval rows with `round = contracts.round`.
- **Holders ("With"):** the PENDING rows in the current round; show the assigned user's name, or the role name if unassigned.
- **Assignment:** when a row is created, `assigned_to` = the only user with that role if exactly one exists, else null.
- **Waiting days:** whole days since the oldest PENDING row's `created_at`.
- **Locking:** every workflow action starts with `SELECT … FROM contracts WHERE id = :id FOR UPDATE`.
- **Contract visibility:** REQUESTER sees contracts they own and the children of masters they own; PROCUREMENT, LEGAL, FINANCE and AUDITOR see all contracts. Not visible → 404.
- **Document visibility:** `ALL` → anyone who can see the contract; `LEGAL` → LEGAL, AUDITOR and the contract owner; `FINANCE` → FINANCE, AUDITOR and the contract owner. Not visible → 403 on download, omitted from lists. _(Assumption to confirm with Northstar.)_
- **Child limits:** `check_child_limits(master, child)` is called on create-child and submit; returns OK in v1. Later: child `end_date ≤ master.end_date`; sum of children's `value_usd ≤ master.value_ceiling_usd`.

### Notification rules and messages

| Event | Recipients | Message template |
| --- | --- | --- |
| STEP_ASSIGNED | `assigned_to`, or every user with that role | `{contract_number} needs your {step} review` |
| STEP_APPROVED | contract owner | `{Step} approved {contract_number}` |
| STEP_REJECTED | contract owner | `{Step} rejected {contract_number}: {comment}` |
| READY_TO_EXECUTE | every PROCUREMENT user | `{contract_number} is approved and ready to execute` |

Notifications are inserted in the same transaction as the action. No email in v1.

### Error codes

| Code | HTTP | When |
| --- | --- | --- |
| VALIDATION_ERROR | 400 | Pydantic validation, end before start |
| COMMENT_REQUIRED | 400 | Reject without a comment |
| NO_DOCUMENT | 400 | Submit without a current document |
| UNAUTHENTICATED | 401 | Missing or invalid token |
| ROLE_NOT_ALLOWED | 403 | Role or ownership doesn't allow the action |
| NO_PENDING_STEP | 403 | Caller holds no pending step on this contract in review |
| DOCUMENT_NOT_VISIBLE | 403 | Document access_role excludes the caller |
| NOT_FOUND | 404 | Missing or not visible |
| INVALID_STATUS | 409 | Action not allowed from the current status |
| MASTER_NOT_ACTIVE | 409 | Create child under a non-Active master |
| CHILD_CANNOT_HAVE_CHILDREN | 409 | Create child under a child or standalone |
| HAS_CHILDREN | 409 | Delete a master that has children |

Error body for every error:

```json
{ "error": { "code": "ROLE_NOT_ALLOWED", "message": "Legal cannot decide the Finance step", "status": 403 } }
```

Order of checks in every workflow action: authenticated (401) → contract visible (404) → role/ownership (403) → status (409) → input (400).

---

## 5. API reference

Base path `/api`. All endpoints except login need `Authorization: Bearer <token>`.

### Endpoint list

| Story | Method | Path | Who | Success |
| --- | --- | --- | --- | --- |
| F-01 | POST | /api/auth/login | anyone | 200 |
| F-01 | GET | /api/me | signed in | 200 |
| US-01 | GET | /api/suppliers | signed in | 200 |
| US-01 | POST | /api/suppliers | PROCUREMENT | 201 _(optional; see gap)_ |
| US-01 | POST | /api/contracts | REQUESTER | 201 |
| US-01 | GET | /api/contracts?status=&kind=&parent_id=&supplier_id= | signed in | 200 |
| US-01 | GET | /api/contracts/{id} | signed in | 200 |
| US-01 | PUT | /api/contracts/{id} | owner, DRAFT | 200 |
| US-01 | DELETE | /api/contracts/{id} | owner, DRAFT, round 0 | 204 |
| US-02 | POST | /api/contracts/{id}/documents | owner, DRAFT | 201 |
| US-02 | GET | /api/contracts/{id}/documents | signed in | 200 |
| US-02 | GET | /api/documents/{doc_id}/download | signed in | 200 (file) |
| US-03 | POST | /api/contracts/{id}/submit | owner | 200 |
| US-04/05 | POST | /api/contracts/{id}/approve | PROCUREMENT, LEGAL, FINANCE | 200 |
| US-04/05 | POST | /api/contracts/{id}/reject | PROCUREMENT, LEGAL, FINANCE | 200 |
| US-06 | POST | /api/contracts/{id}/revise | owner | 200 |
| US-07 | POST | /api/contracts/{id}/execute | PROCUREMENT | 200 |
| US-08 | GET | /api/contracts/{id}/tracker | signed in | 200 |
| US-09 | GET | /api/approvals/pending | PROCUREMENT, LEGAL, FINANCE | 200 |
| US-11 | GET | /api/contracts/{id}/audit | owner, AUDITOR | 200 |
| US-11 | GET | /api/audit?from=&to=&result=&contract_id= | AUDITOR | 200 |
| US-12 | GET | /api/dashboard | signed in | 200 |
| US-13 | GET | /api/notifications?unread= | signed in | 200 |
| US-13 | POST | /api/notifications/{id}/read | recipient | 200 |
| US-13 | POST | /api/notifications/read-all | signed in | 200 |
| US-14 | POST | /api/contracts/{id}/children | REQUESTER | 201 |
| US-16 | GET | /api/contracts/{id}/children | signed in | 200 |

**Gap to decide:** `POST /api/suppliers` has no story. Default: keep suppliers seed-only and skip this endpoint.

### Schemas

Names below are the Pydantic model names (and the generated TypeScript type names).

```text
LoginRequest        { email: str }
LoginResponse       { access_token: str, token_type: "bearer", user: UserOut }
UserOut             { id: uuid, name: str, email: str, role: Role }
SupplierOut         { id, name, category, status }

ContractCreate      { contract_kind: "STANDALONE" | "MASTER", supplier_id: uuid, title: str (1–200),
                      contract_type: str, value_usd: decimal ≥ 0, value_ceiling_usd: decimal | null,
                      start_date: date, end_date: date, notice_days: int | null, auto_renew: bool = false }
ContractUpdate      { same fields as ContractCreate, all optional; contract_kind not changeable }
ChildCreate         { title, contract_type?, value_usd, start_date, end_date, changes_legal_terms: bool = false }

ContractSummary     { id, contract_number, contract_kind, title, supplier: { id, name }, value_usd,
                      status, owner: UserRef, parent: ContractRef | null, holders: [Holder],
                      updated_at }
ContractOut         ContractSummary + { contract_type, value_ceiling_usd, changes_legal_terms,
                      start_date, end_date, notice_days, auto_renew, round, executed_at, created_at }
UserRef             { id, name }
ContractRef         { id, contract_number, title }
Holder              { step: ApprovalStep, role: Role, user: UserRef | null }

DocumentOut         { id, version, file_name, access_role, is_current, uploaded_by: UserRef, uploaded_at }

DecisionRequest     { comment: str | null }          # required (non-empty) for reject
DecisionResult      { id, contract_number, status, step, decision, decided_at }
TransitionResult    { id, contract_number, status, round }      # submit, revise, execute

ApprovalOut         { step, decision, assigned_to: UserRef | null, decided_by: UserRef | null,
                      comment: str | null, created_at, decided_at: datetime | null }
Tracker             { id, contract_number, contract_kind, title, status, round,
                      with: [Holder], waiting_days: int | null,
                      approvals: [ApprovalOut], history: [ApprovalOut] (earlier rounds),
                      parent: ContractRef | null, children: [ChildSummary] }
ChildSummary        { id, contract_number, title, status, with: [Holder],
                      approvals: [{ step, decision }] }

PendingItem         { contract_id, contract_number, title, step, kind, waiting_days, created_at }
AuditOut            { id, contract_id, contract_number, actor: UserRef, action, from_status, to_status,
                      result, detail, created_at }
Dashboard           { unread_notifications: int, counts_by_status: { <ContractStatus>: int },
                      my_pending: [PendingItem], recent_contracts: [ContractSummary] (10) }
NotificationOut     { id, type, contract_id, contract_number, message, is_read, created_at, read_at }
ErrorBody           { error: { code: str, message: str, status: int } }
```

### Examples

`POST /api/auth/login` → `{ "email": "legal@northstar.test" }` → 200 with token and user.

`POST /api/contracts`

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

`POST /api/contracts/{id}/reject` → `{ "comment": "Liability cap missing in section 9" }` → 200

```json
{ "id": "c42a…", "contract_number": "NS-1004", "status": "REJECTED", "step": "LEGAL", "decision": "REJECTED", "decided_at": "2026-12-01T16:02:00Z" }
```

`GET /api/contracts/{id}/tracker` (master with a child)

```json
{
  "id": "c42a…", "contract_number": "NS-1008", "contract_kind": "MASTER", "title": "Apex Managed Services master agreement",
  "status": "ACTIVE", "round": 1, "with": [], "waiting_days": null,
  "approvals": [
    { "step": "PROCUREMENT", "decision": "APPROVED", "assigned_to": {"id": "…", "name": "Procurement User"}, "decided_by": {"id": "…", "name": "Procurement User"}, "comment": null, "created_at": "…", "decided_at": "…" },
    { "step": "LEGAL", "decision": "APPROVED", "…": "…" },
    { "step": "FINANCE", "decision": "APPROVED", "…": "…" }
  ],
  "history": [], "parent": null,
  "children": [
    { "id": "d91f…", "contract_number": "NS-1008-01", "title": "Q1 network support SOW", "status": "LEGAL_FINANCE_REVIEW",
      "with": [ { "step": "FINANCE", "role": "FINANCE", "user": {"id": "…", "name": "Finance User"} } ],
      "approvals": [ { "step": "PROCUREMENT", "decision": "APPROVED" }, { "step": "FINANCE", "decision": "PENDING" } ] }
  ]
}
```

`POST /api/contracts/{id}/children` → `{ "title": "Q2 network support SOW", "value_usd": 40000, "start_date": "2027-04-01", "end_date": "2027-06-30", "changes_legal_terms": false }` → 201 `ContractOut` with `contract_kind: "CHILD"`, `parent`, `status: "DRAFT"`.

`GET /api/dashboard`

```json
{
  "unread_notifications": 3,
  "counts_by_status": { "DRAFT": 3, "PROCUREMENT_REVIEW": 1, "LEGAL_FINANCE_REVIEW": 3, "APPROVED": 1, "ACTIVE": 1, "REJECTED": 1 },
  "my_pending": [ { "contract_id": "…", "contract_number": "NS-1004", "title": "…", "step": "LEGAL", "kind": "MASTER", "waiting_days": 2, "created_at": "…" } ],
  "recent_contracts": [ ]
}
```

---

## 6. Seed data

Created by US-00 (`app/seed.py`), idempotent (`ON CONFLICT DO NOTHING` on email, supplier name, contract_number). Stories reference these rows in tests and fixtures, so no story has to create a state another story produces.

### Users

| Email | Name | Role |
| --- | --- | --- |
| requester1@northstar.test | Riya Requester | REQUESTER |
| requester2@northstar.test | Sam Requester | REQUESTER |
| procurement@northstar.test | Dana Lee | PROCUREMENT |
| legal@northstar.test | Ravi Kumar | LEGAL |
| finance@northstar.test | Maria Chen | FINANCE |
| auditor@northstar.test | Alex Auditor | AUDITOR |

### Suppliers

Apex Managed Services (Managed services), Bluepeak Software (Software), Cedar Consulting (Consulting), Delta Equipment (Equipment), Evergreen Infrastructure (Infrastructure) — all ACTIVE.

### Contracts

All owned by requester1 unless noted; each has one current document (ALL) unless noted.

| Contract | Kind | Status | Round | Approval rows (current round) | Notes | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| NS-1001 | STANDALONE | DRAFT | 0 | — | has document | US-01, US-02, US-03 |
| NS-1002 | STANDALONE | DRAFT | 0 | — | **no document** | US-03 |
| NS-1003 | MASTER | PROCUREMENT_REVIEW | 1 | PROCUREMENT PENDING | | US-04, US-09 |
| NS-1004 | MASTER | LEGAL_FINANCE_REVIEW | 1 | PROC APPROVED; LEGAL PENDING; FINANCE PENDING | extra **FINANCE-only** document | US-02, US-05, US-08, US-09 |
| NS-1005 | STANDALONE | LEGAL_FINANCE_REVIEW | 1 | PROC APPROVED; LEGAL APPROVED; FINANCE PENDING | | US-05, US-08 |
| NS-1006 | STANDALONE | APPROVED | 1 | all APPROVED | | US-07 |
| NS-1007 | STANDALONE | REJECTED | 1 | PROC APPROVED; LEGAL REJECTED ("Liability cap missing in section 9"); FINANCE PENDING | | US-06, US-08, US-10 |
| NS-1008 | MASTER | ACTIVE | 1 | all APPROVED | Apex Managed Services, $250,000, executed | US-14, US-16 |
| NS-1008-01 | CHILD of NS-1008 | LEGAL_FINANCE_REVIEW | 1 | PROC APPROVED; FINANCE PENDING | `changes_legal_terms = false`, $40,000 | US-09, US-15, US-16 |
| NS-1009 | MASTER | DRAFT | 0 | — | owner requester2 | US-14 |

Plus: audit rows matching each seeded transition; unread notifications for requester1 (STEP_REJECTED on NS-1007, STEP_APPROVED on NS-1005) and legal (STEP_ASSIGNED on NS-1004); placeholder PDFs written to `storage/`.

The contract number sequence starts at 1100 so new contracts never collide with seed rows.

---

## 7. Wave 0 — Foundation (merge first)

Built together by the Data owner (US-00) and the Backend owner (F-01 backend) while the Frontend owner builds the F-01 shell. Target: merged within the first few hours.

### US-00 Set up the base database

**Story:** As the build team, I want one script that creates the database schema and loads seed data, so that every developer starts from the same database and the other stories can begin.

**Branch:** `feature/us-00-database`

**Owns:** `docker-compose.yml`, `.env.example`, `.gitattributes`, `.gitignore`, `Makefile`, `db/init/01_create_app_user.sh`, `storage/.gitkeep`, `backend/requirements.txt`, `backend/alembic.ini`, `backend/alembic/`, `backend/app/db.py`, `backend/app/config.py`, `backend/app/models.py`, `backend/app/seed.py`, `backend/tests/test_db_setup.py`

**Acceptance criteria**

- Given a fresh machine with Docker, when a developer runs the setup command, then PostgreSQL starts and all seven tables are created with their keys, constraints and indexes.
- Given the schema exists, when the seed step runs, then users for every role, suppliers and the seed contracts in section 6 are loaded.
- Given setup has already run, when it runs again, then it finishes without errors or duplicate rows.
- Given a developer wants a clean start, when they run the reset command, then the database is dropped, recreated and reseeded.
- Given a later story needs a schema change, when it is added, then it is a new migration, never an edit to an earlier one.

**Files to create**

`docker-compose.yml`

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

`db/init/01_create_app_user.sh`

```bash
#!/bin/bash
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE ROLE ${APP_DB_USER} LOGIN PASSWORD '${APP_DB_PASSWORD}';
  GRANT CONNECT ON DATABASE ${POSTGRES_DB} TO ${APP_DB_USER};
  GRANT USAGE ON SCHEMA public TO ${APP_DB_USER};
EOSQL
```

`Makefile`

```makefile
.PHONY: db-up db-migrate db-seed db-setup db-reset db-test api web test types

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

api:
	cd backend && uvicorn app.main:app --reload --port 8000

web:
	cd frontend && npm run dev

test:
	cd backend && pytest -q

types:
	cd frontend && npx openapi-typescript http://localhost:8000/openapi.json -o src/api/types.ts
```

`backend/requirements.txt`: `fastapi`, `uvicorn[standard]`, `sqlalchemy>=2.0`, `alembic`, `psycopg[binary]`, `pydantic>=2`, `pydantic-settings`, `python-dotenv`, `pyjwt`, `python-multipart`, `pytest`, `httpx`.

**Tasks**

1. Models in `app/models.py` exactly as section 4 (enums as SQLAlchemy `Enum` with `name=` matching the enum names).
2. `alembic/env.py` loads `.env` from the repo root and uses `ADMIN_DATABASE_URL`.
3. Generate `0001_initial_schema.py`; hand-add: the two check constraints, the partial unique index on `contract_documents(contract_id) where is_current`, the `approvals` comment check, `contract_number_seq` starting at 1100, and the grants (read `APP_DB_USER` from the environment).
4. `app/seed.py` loads section 6 data; writes placeholder files; safe to run twice.

**Setup steps (runbook)**

1. `git clone <repo> clm-approvals && cd clm-approvals`
2. `cp .env.example .env` (PowerShell: `Copy-Item .env.example .env`)
3. `docker compose up -d --wait db`
4. `cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt` (PowerShell: `.venv\Scripts\Activate.ps1`)
5. `alembic upgrade head`
6. `python -m app.seed`
7. Verify: `docker compose exec db psql -U clm_admin -d clm -c "\dt"` shows eight tables (seven + `alembic_version`); `pytest tests/test_db_setup.py -q` passes.
8. Reset any time: `make db-reset`.

**Tests (`tests/test_db_setup.py`)**

- Every table and enum exists.
- Insert with end before start fails; duplicate (contract_id, round, step) fails; `parent_contract_id` on a STANDALONE fails; second current document for one contract fails.
- App user (`DATABASE_URL`) cannot UPDATE or DELETE `audit_log`.
- Seed counts: 6 users, 5 suppliers, 10 contracts; running the seed again changes no counts.

**Troubleshooting**

| Symptom | Fix |
| --- | --- |
| Port 5432 in use | Set `POSTGRES_PORT=5433` in `.env` and in both URLs |
| `password authentication failed` / `role "clm_app" does not exist` | The init script only runs on an empty volume (and needs LF line endings): `make db-reset` |
| `ModuleNotFoundError: app` | Run from `backend/` with `.venv` active |
| Alembic `Can't locate revision` | Branch switch; `make db-reset` |

**Done when:** a teammate runs `make db-setup && make db-test` from a fresh clone and every test passes.

### F-01 Shared platform kit

**Story:** As the build team, we want the shared building blocks in place once, so that every story can be built and tested on its own.

**Branch:** `feature/f-01-platform`

**Backend — owns** `app/main.py`, `app/auth.py`, `app/errors.py`, `app/schemas/*`, `app/services/audit.py`, `app/services/notifications.py`, `app/services/workflow_core.py`, `app/services/visibility.py`, `app/routers/auth.py`, `tests/conftest.py`, `tests/test_f01_platform.py`

1. `main.py`: create `FastAPI(title="Northstar CLM")`, CORS for `http://localhost:5173`, register error handlers, and auto-include every `router` object found in `app/routers/*.py` under prefix `/api`.
2. `auth.py`: `POST /api/auth/login` (email of a seeded user; no password in v1) returns a JWT; `GET /api/me`; dependencies `get_current_user()` (401 `UNAUTHENTICATED`) and `require_role(*roles)` (403 `ROLE_NOT_ALLOWED`).
3. `errors.py`: `class AppError(Exception)` with `code`, `status`, `message`; handlers that return the error body for `AppError`, `RequestValidationError` (400 `VALIDATION_ERROR`) and HTTP 401/404.
4. `services/audit.py`: `record(session, actor, action, contract=None, from_status=None, to_status=None, result="ALLOWED", detail=None)`. Plus a helper `deny(session, actor, action, contract, error: AppError)` that writes a DENIED row in its own short transaction and re-raises.
5. `services/notifications.py`: `notify(session, event, contract, step=None, comment=None)` implementing the recipient rules and message templates in section 4.
6. `services/workflow_core.py`: `lock_contract(session, id)`, `required_steps(contract)`, `current_round_rows(session, contract)`, `holders(session, contract)`, `waiting_days(rows)`, `assign_user_for(session, role)`, `create_step(session, contract, step)` (inserts row + STEP_ASSIGNED notification), `check_child_limits(master, child)` (returns None in v1).
7. `services/visibility.py`: `can_see_contract(user, contract)`, `visible_contracts_query(session, user)`, `can_see_document(user, contract, document)`.
8. `schemas/`: every model in section 5, frozen.
9. Every story router file exists as a stub so `/docs` lists all endpoints; stubs return 501 until the story lands. Stub files: `routers/contracts.py`, `documents.py`, `submit.py`, `decisions.py`, `revise.py`, `execute.py`, `tracker.py`, `pending.py`, `audit.py`, `dashboard.py`, `notifications.py`, `children.py`. Each story then replaces its own stub. Also create three service stubs that other stories call, so no story waits on another: `services/completion.py` (`complete()` sets APPROVED when every required row is APPROVED — US-05 replaces it), `services/pending.py` (`list_for()` returns `[]` — US-09 replaces it), `services/children_summary.py` (`summarize()` returns `[]` — US-16 replaces it).
10. `tests/conftest.py`: a session-scoped fixture that runs `make db-reset`-equivalent (migrate + seed into a fresh database), a TestClient, and `login_as(email_or_role) -> headers`. Each test that changes data runs inside a transaction that is rolled back, or re-seeds.

**Frontend — owns** `frontend/package.json`, `vite.config.ts`, `src/main.tsx`, `src/routes.tsx`, `src/app/*`, `src/api/client.ts`, `src/api/types.ts`, `src/pages/Login.tsx`, `src/mocks/index.ts`

1. Vite + React + TypeScript; React Router; layout with a top bar (user, role, notifications badge slot) and a nav by role.
2. Login page: dropdown of the six seeded users → `POST /api/auth/login`; token in `sessionStorage`; auth context.
3. `client.ts`: `api.get/post/put/delete` adding the bearer token; on error, show `error.message` in a banner and throw; when `VITE_USE_MOCKS=true`, resolve requests from `src/mocks/*.json` by method + path.
4. `types.ts` generated with `make types`.
5. `routes.tsx` with `/login` and `/` (dashboard placeholder); each story appends one line.

**Tests (`tests/test_f01_platform.py`):** login returns a token for each seeded user; `/api/me` without a token → 401 body shape; `require_role` refuses the wrong role with 403 body shape; `notify()` sends STEP_ASSIGNED to the right users; `required_steps()` returns the right steps for each kind and flag.

**Done when:** all six users can log in; `/docs` lists every endpoint; the frontend runs in mock mode; foundation tests pass.

---

## 8. Wave 1 — User stories

Every card is self-contained. "Starts from" names the seed rows to use; nothing depends on another Wave 1 story being merged. Backend and frontend parts can be built by different people.

### Intake

#### US-01 Create a contract request

**Story:** As a Requester, I want to create a contract request for a supplier, so that Procurement has the details it needs to start review.

**Branch:** `feature/us-01-create-contract` · **Starts from:** seeded suppliers; NS-1001 (Draft); NS-1003 (not Draft)

**Acceptance criteria**

- Given I am signed in as a Requester, when I enter supplier, title, contract type, value, start date and end date and save, then a contract is created in Draft with me as owner.
- Given a required field is missing or the end date is before the start date, when I save, then I see which field is wrong and nothing is saved.
- Given a contract is in Draft, when I edit and save it, then the changes are kept and recorded in the audit trail.

**Backend — owns** `routers/contracts.py`, `services/contracts.py`, `tests/test_us01_contracts.py`

- `GET /api/suppliers` → `[SupplierOut]` (ACTIVE only).
- `POST /api/contracts` (REQUESTER) → 201 `ContractOut`; `contract_kind` STANDALONE or MASTER only (CHILD → 400); number from `contract_number_seq`; status DRAFT, round 0; audit CREATE.
- `GET /api/contracts?status=&kind=&parent_id=&supplier_id=` → `[ContractSummary]` filtered by `visible_contracts_query`.
- `GET /api/contracts/{id}` → `ContractOut` (404 if not visible).
- `PUT /api/contracts/{id}` owner + DRAFT → `ContractOut`; audit UPDATE.
- `DELETE /api/contracts/{id}` owner + DRAFT + round 0 + no children → 204; audit DELETE.

**Frontend — owns** `pages/ContractList.tsx`, `pages/NewContract.tsx`, `pages/EditContract.tsx`, `mocks/us01.json`; routes `/contracts`, `/contracts/new`, `/contracts/:id/edit`

- List: table with number, title, supplier, kind, value, status, holders, updated; status and kind filters; "New contract" button for Requesters.
- Form: supplier dropdown, title, type, value, start/end date, notice days, auto-renew, kind (Standalone/Master), value ceiling (Master only); client-side required and date checks; show API field errors.

**Tests:** create 201 and DRAFT/round 0/owner set; missing title 400; end before start 400; kind CHILD 400; Legal create 403; edit NS-1001 200 + audit UPDATE; edit NS-1003 409 `INVALID_STATUS`; requester2 edit NS-1001 403; delete NS-1001 204; requester2 list does not include requester1's contracts.

#### US-02 Upload and version contract documents

**Story:** As a Requester, I want to upload contract documents with versions, so that reviewers always see the current version.

**Branch:** `feature/us-02-documents` · **Starts from:** NS-1001 (one document), NS-1004 (Finance-only document)

**Acceptance criteria**

- Given a contract in Draft, when I upload a document, then it is stored as version 1 and marked current.
- Given a current version exists, when I upload a new one, then it becomes the current version and earlier versions remain viewable but are labelled superseded.
- Given a document is marked as Legal-only or Finance-only, when a user without that role opens the contract, then the document is not shown or downloadable.

**Backend — owns** `routers/documents.py`, `services/documents.py`, `tests/test_us02_documents.py`

- `POST /api/contracts/{id}/documents` (multipart: `file`, `access_role` default ALL) owner + DRAFT → 201 `DocumentOut`; version = max + 1; previous current set false in the same transaction; file saved under `STORAGE_DIR/{contract_id}/v{version}_{file_name}`; audit UPLOAD_DOCUMENT.
- `GET /api/contracts/{id}/documents` → `[DocumentOut]` filtered by `can_see_document`, newest version first.
- `GET /api/documents/{doc_id}/download` → file stream; 403 `DOCUMENT_NOT_VISIBLE` if hidden.

**Frontend — owns** `components/DocumentsPanel.tsx`, `mocks/us02.json`

- Panel for the contract detail page: list with version, name, access, Current/Superseded tag, download link; upload control with access selector (owner, Draft only).

**Tests:** upload to NS-1001 creates v2 current and v1 not current; upload to NS-1003 409; non-owner upload 403; Legal lists NS-1004 without the Finance-only file; Legal download of it 403; Finance and Auditor download 200.

#### US-03 Submit a contract for approval

**Story:** As a Requester, I want to submit my contract, so that the approval process starts without email.

**Branch:** `feature/us-03-submit` · **Starts from:** NS-1001 (submittable), NS-1002 (no document)

**Acceptance criteria**

- Given a Draft contract with at least one current document, when I submit, then its status becomes Procurement Review and a Pending approval is assigned to Procurement.
- Given a Draft contract with no document, when I submit, then submission is refused with a clear message.
- Given a contract is submitted, when I try to edit it, then editing is blocked until it returns to Draft.

**Backend — owns** `routers/submit.py`, `services/submit.py`, `tests/test_us03_submit.py`

- `POST /api/contracts/{id}/submit` owner → 200 `TransitionResult`: lock; DRAFT required (409); current document required (400 `NO_DOCUMENT`); `check_child_limits` for a child; round + 1; `create_step(PROCUREMENT)` (adds STEP_ASSIGNED); status PROCUREMENT_REVIEW; audit SUBMIT. Refusals write DENIED audit rows.

**Frontend — owns** `components/SubmitButton.tsx`, `mocks/us03.json`

- Button on the detail page for the owner when DRAFT; disabled with a hint when no current document; on success refresh the tracker.

**Tests:** submit NS-1001 → PROCUREMENT_REVIEW, round 1, one PENDING Procurement row, notification for procurement@; submit NS-1002 400 `NO_DOCUMENT` + DENIED audit; requester2 submit NS-1001 403; submit NS-1003 409; PUT after submit 409.

### Approval

#### US-04 Review a contract as Procurement

**Story:** As Procurement, I want to review a contract first, so that only commercially sound contracts reach Legal and Finance.

**Branch:** `feature/us-04-procurement-review` · **Starts from:** NS-1003 (Procurement PENDING)

**Acceptance criteria**

- Given a contract in Procurement Review, when Procurement approves, then the status becomes Legal and Finance Review and Pending approvals are created for Legal and for Finance at the same time.
- Given a contract in Procurement Review, when Procurement rejects with a reason, then the status becomes Rejected and the reason is visible to the Requester.
- Given a reject action without a reason, when Procurement submits it, then it is refused.

**Backend — owns** `routers/decisions.py`, `services/decisions.py`, `tests/test_us04_procurement.py`

- `POST /api/contracts/{id}/approve` and `/reject` (`DecisionRequest`) → 200 `DecisionResult`.
- `services/decisions.decide(session, contract_id, user, decision, comment)`: lock; status must be a review status (409); find the PENDING row in the current round whose `approver_role` = user.role (403 `NO_PENDING_STEP`); reject needs a non-empty comment (400 `COMMENT_REQUIRED`); update the row; then:
  - PROCUREMENT approved → status LEGAL_FINANCE_REVIEW; `create_step` for each `required_steps(contract)`; `notify(STEP_APPROVED)`.
  - any reject → status REJECTED; `notify(STEP_REJECTED)`.
  - LEGAL/FINANCE approved → call `services/completion.complete(session, contract)` (US-05).
  - Audit APPROVE/REJECT; DENIED on refusals.

> Until US-05 merges, `services/completion.py` exists as a Wave 0 stub that sets APPROVED when all required rows are APPROVED. US-05 replaces it and adds its tests. Assign US-04 and US-05 to the same backend owner where possible.

**Frontend — owns** `components/DecisionButtons.tsx`, `components/RejectDialog.tsx`, `mocks/us04.json`

- Approve and Reject buttons shown only when the tracker's `with` contains the user's role; Reject opens a dialog that requires a comment.

**Tests:** Procurement approves NS-1003 → LEGAL_FINANCE_REVIEW with LEGAL and FINANCE PENDING rows and notifications to legal@ and finance@ and requester1; Procurement rejects with comment → REJECTED, requester1 notified with reason; reject without comment 400; Finance on NS-1003 403 `NO_PENDING_STEP` + DENIED audit; Requester approve 403.

#### US-05 Review in parallel as Legal and Finance

**Story:** As Legal or Finance, I want to review at the same time as the other function, so that neither waits on the other.

**Branch:** `feature/us-05-parallel-review` · **Starts from:** NS-1004 (both pending), NS-1005 (Legal approved, Finance pending)

**Acceptance criteria**

- Given a contract in Legal and Finance Review, when Legal approves and Finance has not decided, then the status stays Legal and Finance Review and the tracker shows Legal Approved, Finance Pending.
- Given both Legal and Finance have approved, in either order, when the second approval is saved, then the status becomes Approved.
- Given either Legal or Finance rejects with a reason, when the rejection is saved, then the status becomes Rejected, even if the other already approved.
- Given a Legal user, when they try to approve the Finance step (or the reverse), then the action is refused with 403 and logged as denied.

**Backend — owns** `services/completion.py`, `tests/test_us05_parallel.py`

- `complete(session, contract)`: if every row for `required_steps(contract)` in the current round is APPROVED → status APPROVED and `notify(READY_TO_EXECUTE)`; otherwise unchanged. Runs inside the locked transaction from `decide()`.

**Frontend — owns** `mocks/us05.json` (fixtures: both pending; Legal approved/Finance pending; approved; rejected) used by the tracker and decision buttons.

**Tests:** Finance approves NS-1005 → APPROVED and procurement@ notified READY_TO_EXECUTE; on NS-1004 Legal then Finance → APPROVED, and Finance then Legal → APPROVED (two tests, fresh seed); Legal approves NS-1004 then Finance rejects → REJECTED; Legal approving twice → 403 `NO_PENDING_STEP`; two threads approving NS-1004 Legal and Finance at the same time → final status APPROVED exactly once (one READY_TO_EXECUTE notification).

#### US-06 Reject, revise and resubmit

**Story:** As a Requester, I want to fix a rejected contract and resubmit it, so that a rejection does not mean starting over.

**Branch:** `feature/us-06-revise` · **Starts from:** NS-1007 (REJECTED, round 1)

**Acceptance criteria**

- Given a Rejected contract I own, when I choose Revise, then it returns to Draft with the rejection reason still visible.
- Given a revised contract, when I resubmit, then it goes to Procurement Review and all earlier approvals are reset to Pending (assumption to confirm).
- Given a Rejected contract, when an approver tries to approve it, then the action is refused and nothing changes.

**Backend — owns** `routers/revise.py`, `services/revise.py`, `tests/test_us06_revise.py`

- `POST /api/contracts/{id}/revise` owner + REJECTED → 200 `TransitionResult` (DRAFT; round unchanged); audit REVISE.
- Resubmit uses `POST /submit` (US-03 behaviour: round + 1, new PENDING rows). Earlier rounds stay as `history` in the tracker.

**Frontend — owns** `components/RejectedBanner.tsx`, `mocks/us06.json`

- Banner on Rejected and on Draft-after-revise contracts: step, reviewer, reason, time (from the latest rejected row); Revise button for the owner.

**Tests:** revise NS-1007 → DRAFT; requester2 revise 403; revise NS-1001 409; approve NS-1007 409 `INVALID_STATUS`; after revise + submit (call the submit service directly if US-03 isn't merged), round 2 has one PENDING Procurement row and round 1 rows are unchanged.

#### US-07 Mark an approved contract Executed

**Story:** As Procurement, I want to mark an approved contract as executed, so that everyone knows it is in force.

**Branch:** `feature/us-07-execute` · **Starts from:** NS-1006 (APPROVED)

**Acceptance criteria**

- Given an Approved contract, when Procurement marks it Executed, then the status becomes Active with the execution date recorded.
- Given a contract that is not Approved, when anyone tries to mark it Executed, then the action is refused with a clear message.
- Given a user who is not Procurement, when they try to mark it Executed, then the action is refused with 403 and logged as denied.

**Backend — owns** `routers/execute.py`, `services/execute.py`, `tests/test_us07_execute.py`

- `POST /api/contracts/{id}/execute` PROCUREMENT + APPROVED → 200 `TransitionResult`; executed_at = now; audit EXECUTE.

**Frontend — owns** `components/ExecuteButton.tsx`, `mocks/us07.json`

**Tests:** execute NS-1006 → ACTIVE with executed_at; execute NS-1004 409; Legal 403 + DENIED audit.

### Visibility and control

#### US-08 See a contract's status, holder and approvals

**Story:** As any user, I want to see where a contract is and who must act next, so that I don't have to chase people by email.

**Branch:** `feature/us-08-tracker` · **Starts from:** NS-1004, NS-1005, NS-1007

**Acceptance criteria**

- Given a contract I am allowed to see, when I open it, then I see its status, who it is with now (role and person), and how long it has been waiting.
- Given a contract in review, when I open it, then each approval step shows Approved, Pending or Rejected with the person's name and time; a rejection also shows its reason.
- Given the contract list, when I filter by status, then I see each contract's status, current holder and pending approvers in one row.
- Given an approver decides, when I refresh the contract, then the tracker reflects the decision immediately.

**Backend — owns** `routers/tracker.py`, `services/tracker.py`, `tests/test_us08_tracker.py`

- `GET /api/contracts/{id}/tracker` → `Tracker`: current-round `approvals`, earlier rounds in `history`, `with` from `holders()`, `waiting_days`, `parent`. `children` is filled by `services/children_summary.summarize(session, master)` when it exists (US-16), else `[]` — import it inside a `try/except ImportError` stub created in Wave 0.

**Frontend — owns** `pages/ContractDetail.tsx`, `components/Tracker.tsx`, `mocks/us08.json`; route `/contracts/:id`

- Detail page layout: header (number, title, kind, supplier, value, dates, status pill), Tracker, then slots for `DocumentsPanel` (US-02), `SubmitButton` (US-03), `DecisionButtons` (US-04), `RejectedBanner` (US-06), `ExecuteButton` (US-07), `ChildrenPanel` / `ParentLink` (US-16). Each slot renders the component if it exists.
- Tracker: status pill, With (role · name), waiting days, step table with decision pills (Approved green, Pending amber, Rejected red — each with its word), name, time, reason.

**Tests:** NS-1005 tracker: Legal APPROVED, Finance PENDING, `with` = Finance · Maria Chen; NS-1007 shows the Legal rejection comment; requester2 tracker for NS-1004 → 404.

#### US-09 See my pending approvals

**Story:** As an approver, I want one list of contracts waiting on me, so that nothing stalls in my queue.

**Branch:** `feature/us-09-pending` · **Starts from:** NS-1003, NS-1004, NS-1005, NS-1008-01

**Acceptance criteria**

- Given I am Legal, when I open My approvals, then I see only contracts with a Pending Legal step, oldest first, with days waiting.
- Given I approve or reject a contract, when the list refreshes, then that contract is removed from it.

**Backend — owns** `contracts/router.py`, `contracts/service.py`, `contracts/repository.py`, `tests/test_us09_pending.py`

- `GET /api/approvals/pending` (PROCUREMENT, LEGAL, FINANCE) → `[PendingApproval]`: the existing role-specific repository queries return PENDING rows from each contract's current round, for contracts in review status, assigned to the caller or unassigned to their role; oldest first. The response includes `created_at`; the page derives days waiting from it.

**Frontend — owns** `frontend/src/pages/ApprovalsPage.tsx`, `frontend/src/layout/AppShell.tsx`; route `/approvals`. The page shows the queue and, for Procurement, approved contracts ready to execute. The navigation count refreshes on route changes and window focus.

**Tests:** current-round filters exclude stale Legal, Finance and Procurement approvals; the queue is oldest first. With the current seed, Procurement sees NS-1002 and Finance sees NS-1003 and NS-1042-01; Requester receives 403.

#### US-10 Restrict actions and documents by role

**Story:** As the business owner, I want every action checked against the user's role on the server, so that no one can bypass an approval.

**Branch:** `feature/us-10-security` · **Starts from:** all seed rows

**Acceptance criteria**

- Given any user calls an action their role does not allow, when the request reaches the server, then it is refused with 403, the status is unchanged and a denied entry is written to the audit trail.
- Given an action that does not match the contract's status (such as approving a Rejected contract), when it is attempted, then it is refused with 409 and a clear message.
- Given any future AI assistant or MCP tool (phase 2), when it is used, then it cannot approve, reject, submit or execute a contract.

**Backend — owns** `tests/test_us10_security.py` (the checks live in Wave 0 helpers and each story's service)

- A parametrised suite over every write endpoint × every role, asserting allowed/denied, unchanged status and a DENIED audit row.

**Frontend — owns** `components/Can.tsx` (renders children only if `role` and `status` allow the action; mirrors the state-machine table)

**Tests:** every endpoint without a token → 401 body; Requester approve NS-1003 → 403 + DENIED row + status unchanged; Auditor POST anything → 403; approve NS-1007 → 409; Legal approve NS-1005's Finance step → 403.

#### US-11 Review the audit trail

**Story:** As an Auditor, I want a complete record of decisions, so that I can prove approvals were controlled.

**Branch:** `feature/us-11-audit` · **Starts from:** seeded audit rows

**Acceptance criteria**

- Given any contract, when I open its audit trail, then every action shows who, what, when, the status before and after, and whether it was allowed or denied.
- Given I am an Auditor, when I try to change a contract, then the action is refused.
- Given audit entries, when any user tries to edit or delete one, then it is not possible.

**Backend — owns** `routers/audit.py`, `tests/test_us11_audit.py`

- `GET /api/contracts/{id}/audit` (owner or AUDITOR) → `[AuditOut]` oldest first.
- `GET /api/audit?from=&to=&result=&contract_id=` (AUDITOR) → `[AuditOut]` newest first.
- No write endpoints.

**Frontend — owns** `pages/AuditView.tsx`, `mocks/us11.json`; route `/audit`

- Table with filters (contract, date range, result); allowed/denied shown as words.

**Tests:** Auditor reads NS-1007's trail including the REJECT row; requester2 reads NS-1001's trail → 403; `/api/audit?result=DENIED` returns only DENIED rows; direct SQL UPDATE on `audit_log` as the app user fails.

### Dashboard

#### US-12 See a dashboard of my work

**Story:** As any user, I want one dashboard with my notifications and work, so that I know what changed and what needs me without searching.

**Branch:** `feature/us-12-dashboard` · **Starts from:** full seed

**Acceptance criteria**

- Given I sign in, when the dashboard opens, then I see my notifications (unread first), count tiles by status, My pending approvals and recently updated contracts.
- Given the count tiles, when I compare them with the contract list filtered by status, then the numbers match.
- Given a tile or a pending item, when I select it, then I go to the matching contracts or the contract itself.

**Backend — owns** `backend/dashboard/`, `backend/tests/test_us12_dashboard.py`

- `GET /api/dashboard` → `Dashboard`: unpaginated counts using the contract-list visibility predicate (every status key present, 0 if none); `my_pending` from the existing US-09 service (empty for non-approvers); 10 most recent visible contract summaries; caller's unread notification count.

**Frontend — owns** `frontend/src/pages/DashboardPage.tsx`; route `/` is the post-login home for all roles, while an explicit `?next=` is preserved.

- Tiles per status linking to `/contracts?status=…`; My pending and recent contract links; unread notification count. The notification list and mark-read actions are deferred to US-13.

**Tests:** counts match the full visible contract list by status, including beyond one page; requesters see only their own and their masters' child contracts; reviewers' `my_pending` equals `/api/approvals/pending`; unread counts are scoped to the caller.

#### US-13 Get notified of approvals, rejections and assignments

**Story:** As any user, I want in-app notifications when something needs me or changes my contract, so that I don't have to check every contract.

**Branch:** `feature/us-13-notifications` · **Starts from:** seeded notifications; `notify()` from Wave 0

**Acceptance criteria**

- Given I am the Requester, when any step on my contract is approved or rejected, then I get a notification; a rejection includes the reason.
- Given a step is assigned to me (or to my role, if no one is named), when the contract reaches that step, then I get a notification.
- Given a contract becomes Approved, when the last approval is saved, then Procurement gets a ready-to-execute notification.
- Given an unread notification, when I open or mark it read, then it shows as read and the unread count drops.
- Given v1, when a notification is created, then it appears only in the app; no email is sent.

**Backend — owns** `routers/notifications.py`, `tests/test_us13_notifications.py`

- `GET /api/notifications?unread=` → `[NotificationOut]` newest first (caller's only).
- `POST /api/notifications/{id}/read` → `NotificationOut` (403 if not the recipient).
- `POST /api/notifications/read-all` → `{ "updated": n }`.
- Tests for the `notify()` rules (call it directly with seeded contracts).

**Frontend — owns** `components/NotificationsPanel.tsx`, `components/NotificationBadge.tsx`, `mocks/us13.json`

- Badge in the top bar with the unread count (refresh on page change and every 30 seconds); panel lists notifications, unread first; clicking opens the contract and marks it read; "Mark all read".

**Tests:** requester1 sees 2 unread; mark one read → 1 unread and `read_at` set; legal@ marking requester1's notification → 403; `notify(STEP_REJECTED)` on NS-1007 creates a message containing the comment for requester1; `notify(STEP_ASSIGNED, step=LEGAL)` reaches legal@ only.

### Master and child

#### US-14 Create a child SOW under an Active master

**Story:** As a Requester, I want to raise a SOW under an approved master agreement, so that work under the master is contracted without repeating the full review.

**Branch:** `feature/us-14-create-child` · **Starts from:** NS-1008 (Active master), NS-1009 (Draft master), NS-1008-01 (child)

**Acceptance criteria**

- Given a master agreement that is Active, when I create a child SOW with supplier, title, value and dates, then it is saved in Draft and linked to the master.
- Given a master that is not Active, when I try to create a child, then it is refused with a clear message.
- Given a child SOW, when I try to create a child under it, then it is refused; only one level is allowed.
- Given a child SOW in Draft, when I create it, then I can mark whether it changes legal terms.
- Given v1, when a child is created, then its value and end date are not checked against the master (planned later).

**Backend — owns** `routers/children.py`, `services/children.py`, `tests/test_us14_children.py`

- `POST /api/contracts/{id}/children` (REQUESTER, `ChildCreate`) → 201 `ContractOut`: parent visible (404); parent kind MASTER (else 409 `CHILD_CANNOT_HAVE_CHILDREN`); parent ACTIVE (else 409 `MASTER_NOT_ACTIVE`); supplier from parent; contract_type defaults to the parent's; number `{parent}-{nn}`; `check_child_limits()`; audit CREATE_CHILD.
- `GET /api/contracts/{id}/children` → `[ContractSummary]` (404 if not a master).

**Frontend — owns** `components/NewSowForm.tsx`, `mocks/us14.json`; route `/contracts/:id/new-sow`

- "New SOW" button on an Active master (owner); form with title, value, dates, "Changes legal terms" checkbox; supplier shown read-only from the master.

**Tests:** create under NS-1008 → 201, number NS-1008-02, CHILD, DRAFT, parent set, supplier = Apex; under NS-1009 → 409 `MASTER_NOT_ACTIVE`; under NS-1008-01 → 409 `CHILD_CANNOT_HAVE_CHILDREN`; under NS-1001 (standalone) → 409; Legal create → 403; child value larger than master is accepted (no limits in v1).

#### US-15 Approve a child SOW on its own path

**Story:** As Procurement and Finance, I want child SOWs reviewed on a shorter path, so that routine SOWs move faster under an approved master.

**Branch:** `feature/us-15-child-path` · **Starts from:** NS-1008-01 (Finance PENDING only); a flagged child inserted in the test set-up

**Acceptance criteria**

- Given a submitted child SOW that does not change legal terms, when Procurement approves, then only a Finance step is created, and Finance approval makes it Approved.
- Given a child SOW marked as changing legal terms, when Procurement approves, then Legal and Finance review in parallel, as for a master.
- Given a child SOW, when any reviewer rejects with a reason, then it becomes Rejected and the Requester is notified.

**Backend — owns** `tests/test_us15_child_path.py` (the rule is `required_steps()` in Wave 0; a fix there goes through a shared-file pull request)

**Frontend — owns** `mocks/us15.json` (Finance-only child tracker; flagged child tracker)

**Tests:** Finance approves NS-1008-01 → APPROVED, no LEGAL row exists; Legal approve on NS-1008-01 → 403 `NO_PENDING_STEP`; a flagged child in PROCUREMENT_REVIEW, Procurement approves → LEGAL and FINANCE rows; Finance rejects NS-1008-01 → REJECTED, requester1 notified with reason.

#### US-16 See a master's children and their approvals

**Story:** As any user, I want to see every SOW under a master, so that I know which are approved and which are waiting.

**Branch:** `feature/us-16-children-view` · **Starts from:** NS-1008 with NS-1008-01

**Acceptance criteria**

- Given a master I can see, when I open its tracker, then each child SOW shows its status, who holds it, and its approved, pending and rejected steps.
- Given a child's decision changes, when I refresh the master, then the child's row reflects it.
- Given a child SOW, when I open it, then I see which master it belongs to, with a link.

**Backend — owns** `services/children_summary.py`, `tests/test_us16_children_view.py`

- `summarize(session, master) -> [ChildSummary]` (current-round steps and holders for each visible child). The tracker (US-08) picks it up automatically.

**Frontend — owns** `components/ChildrenPanel.tsx`, `components/ParentLink.tsx`, `mocks/us16.json`

- Children panel on a master's detail page: number, title, status, With, step pills; each row links to the child. Parent link on a child: "Under master NS-1008".

**Tests:** NS-1008 tracker `children` contains NS-1008-01 with FINANCE PENDING; after Finance approves NS-1008-01 the master's tracker shows APPROVED; NS-1008-01 tracker `parent` = NS-1008.

---

## 9. Assignment, shared files and merge rules

### Suggested assignment

| Person | Wave 0 | Wave 1 backend | Wave 1 frontend | Wave 2 |
| --- | --- | --- | --- | --- |
| Backend | F-01 backend | US-04, US-05, US-06, US-07 | — | Defect fixes |
| Data | US-00 | US-01, US-14, US-15, US-16 | — | Seed fixes, test data |
| Frontend | F-01 frontend | — | US-01, US-03, US-04, US-05, US-06, US-07, US-08 | UI polish |
| Notifications and dashboard | Review `notify()` | US-02, US-03, US-09, US-12, US-13 | US-09, US-12, US-13 | Dashboard checks |
| QA / Lead | Conventions, reviews, CI | US-08, US-10, US-11 | US-02, US-11, US-14, US-16 | End-to-end tests, README, demo |

Every story starts from seed data, so reassigning one doesn't affect the others.

### Shared files (frozen after Wave 0)

| File | Owner | Change process |
| --- | --- | --- |
| `app/models.py`, `alembic/versions/` | Data | New migration only; never edit `0001` |
| `app/seed.py` | Data | Ask in the team channel; Data adds rows |
| `app/schemas/`, `frontend/src/api/types.ts` | Backend | Additive only; regenerate types in the same pull request |
| `app/errors.py` | Backend | Add codes, never rename |
| `app/services/workflow_core.py`, `notifications.py`, `audit.py`, `visibility.py` | Backend | Small pull request reviewed by the affected story owners |
| `app/main.py` | Backend | Should not need changes (routers auto-register) |
| `frontend/src/routes.tsx` | Frontend | Append one line per page |
| `frontend/src/pages/ContractDetail.tsx` | Frontend (US-08) | Other stories plug into named slots; don't edit the page |

### Merge rules

- Rebase on `main` before opening a pull request; run `make test` locally.
- A story's pull request touches only its own files plus at most one shared-file change, called out in the description.
- If two stories need the same shared change, the shared-file owner makes it once in a separate pull request.

---

## 10. Wave 2 — Integration, verification and demo

### TODO before demo

- [ ] Add `docs/README.md` (index of 01–04, reading order, note that this file wins for build detail)
- [ ] Link 01–04 from the root `README.md` Documentation section (replace the vague “screenshots / other documents” line)
- [ ] Align this plan’s seed IDs / layout / `JWT_SECRET` notes with the as-built repo (`database/*.sql`, flat `backend/`, `AUTH_SECRET`) or call out “planned vs as-built”
- [ ] Create `docs/test-evidence.md` and fill it from the verification table below
- [ ] Write the demo script as a standalone `docs/demo-script.md` (steps in item 5 below)
- [ ] Expand Postman (or check in OpenAPI) beyond Health / US-10 / US-01 to the full workflow surface

1. Set `VITE_USE_MOCKS=false`, run `make db-reset`, `make api`, `make web`, and click through every story.
2. Run the verification tests and record results and screenshots in `docs/test-evidence.md`:

| # | Test | Expected result |
| --- | --- | --- |
| 1 | Master happy path: create → submit → Procurement → Legal + Finance → execute | Active; tracker shows every decision; 6+ audit rows |
| 2 | Legal approves while Finance pending, then Finance rejects | Stays in review until both decide; execute blocked; then Rejected |
| 3 | Requester calls approve | 403; DENIED audit row |
| 4 | Legal approves the Finance step | 403; status unchanged |
| 5 | Approve a Rejected contract | 409; no change |
| 6 | Create a child under a non-Active master | 409 `MASTER_NOT_ACTIVE` |
| 7 | Child SOW without the legal flag | Procurement → Finance → Approved; no Legal row |
| 8 | Child SOW with the legal flag | Legal and Finance in parallel |
| 9 | Create a child under a child | 409 `CHILD_CANNOT_HAVE_CHILDREN` |
| 10 | Master tracker | Each child with status, holder and steps |
| 11 | Rejection and assignment notifications | Owner gets reason; Legal and Finance get assignments |
| 12 | Contract becomes Approved | Procurement notified; read clears the count |
| 13 | Dashboard | Tiles match the list; My pending matches the pending API |
| 14 | Revise and resubmit | Rejected → Draft → Procurement Review; round 2 all Pending |
| 15 | Audit review | Every decision shows who, what, when |

3. Fix defects in order: security and workflow first, UI last.
4. README: what it is; prerequisites; setup (section 7 runbook); run backend and frontend; seeded logins; what is real, simulated and in the backlog.
5. Demo script (about 10 minutes):
   1. Requester creates and submits a $250K master.
   2. Procurement approves; Legal and Finance are notified.
   3. Finance approves; tracker shows Legal pending.
   4. Legal approves → Approved; Procurement is notified and marks it Executed.
   5. Requester raises a child SOW under the Active master; it goes Procurement → Finance only.
   6. Controls: Requester approve → 403; Legal on Finance's step → 403; approve a Rejected contract → 409.
   7. Auditor opens the audit trail, including the denied attempts.
6. State trade-offs: AI/RAG/MCP in phase 2, renewals in v2, child limits designed for.

---

## 11. Definition of done, cut list, after v1

### Definition of done (every story)

- Acceptance criteria and the card's tests pass against the seeded database (`make test`).
- Frontend works in mock mode and against the live API.
- Every state change writes an audit row; every refused action writes a DENIED row.
- Errors use the standard body and the codes in section 4.
- Only the story's own files changed, plus any approved shared-file pull request.
- Reviewed by one teammate and merged to `main`; no secrets committed.

### Cut list if time runs short

Cut in this order; each is independent:

1. US-11 audit view UI (keep the API; show it in Swagger).
2. `read-all` and the recent-contracts panel (parts of US-12, US-13).
3. Document access selector in the UI (keep the server check in US-02).
4. Flagged-child tests in US-15 (keep the Finance-only path).
5. Supplier create endpoint (seed suppliers only).

Never cut: server-side role checks, the parallel approval rule, the audit trail, or the US-10 security tests.

### Open decisions (defaults used in this plan)

| Decision | Default here |
| --- | --- |
| Do all reviewers review again after resubmission? | Yes — new round, all steps Pending |
| Who signs; is signing separate from approving? | Procurement marks Executed |
| Which documents are Legal-only or Finance-only? | Set per upload; owner and Auditor can always see |
| Is Compliance an approver? | No |
| Who sets a child's "changes legal terms" flag? | Requester at creation |
| `POST /api/suppliers` | Not built; suppliers are seeded |

### After v1

| Release | Scope |
| --- | --- |
| Phase 2 | RAG over authorized documents (pgvector), read-only MCP tool, LLM features — all calling the same API with the user's token |
| v2 | Renewals: alerts, owner decision (renew, renegotiate, exit), renewal and termination reviews, missed-deadline escalation |
| Later | Child limits on, email/Slack notifications, e-signature, ERP and supplier-master integration |
