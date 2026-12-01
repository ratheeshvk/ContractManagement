# Contract Management System

FastAPI backend, PostgreSQL database, and React (Vite) frontend.

```
backend/    FastAPI app (API -> Service -> Repository -> DB, Pydantic models)
frontend/   React + TypeScript app
database/   Schema and seed scripts (PostgreSQL)
docs/       Screenshots, recordings, and other project documents
```

## Branch naming

Branch off `main` and use one of these three prefixes only:

| Prefix | Use for | Example |
|---|---|---|
| `feature/` | New functionality or enhancements | `feature/contract-list` |
| `bug/` | Fixing something that doesn't work as intended | `bug/contract-date-filter` |
| `hotfix/` | Urgent fix for a broken `main` (build fails, app won't start) | `hotfix/header-import` |

Rules:

- Format: `<prefix>/<short-description>`
- Lowercase letters, numbers, and hyphens only. No spaces, underscores, or names.
- Keep it short and descriptive (2-5 words).
- Don't commit directly to `main`; open a pull request from your branch.
- `main` is protected: direct pushes, force-pushes, and deletion are blocked. Changes land via PR.
- Branch names are enforced by the `Branch naming` GitHub Action on every pull request.

Valid names match: `^(feature|bug|hotfix)/[a-z0-9]+(-[a-z0-9]+)*$`

```bash
git checkout main
git pull
git checkout -b feature/contract-list
```

## Prerequisites

- Python 3.11+
- Node.js 20+
- PostgreSQL 14+ (the team default is the local Docker Postgres on port 5434) and `psql`

## 1. Database

Create a `.env` file at the **repository root** (not inside `backend/`) and set
`SUPERUSER_DATABASE_URL` to a superuser on your Postgres:

```bash
cp backend/.env.example .env
```

Then, from the repository root:

```bash
make db-setup    # create roles + northstar_clm, create tables, load sample data
make db-verify   # tables, users per role, contracts per status
make db-reset    # drop northstar_clm and rebuild it from scratch
make db-test     # schema and seed checks against the real database
```

The scripts, tables and seed data are described in [`database/README.md`](database/README.md).
Seeded users (mock login): `requester1@`, `requester2@`, `procurement@`, `legal@`,
`finance@`, `auditor@northstar.test`.

## 2. Backend

Install dependencies and start the API:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

uvicorn main:app --reload
```

- API: http://localhost:8000
- Swagger docs: http://localhost:8000/docs

Run the tests:

```bash
pytest
```

## 3. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The app calls the API at `http://localhost:8000` by default; set `VITE_API_URL` to point it elsewhere.

Production build: `npm run build` (output in `dist/`).

## APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/api/auth/login` | Mock login with a seeded email; returns a bearer token (no token needed) |
| GET | `/api/me` | The signed-in user and role |
| GET | `/api/suppliers` | Active suppliers for the contract form |
| GET | `/api/dashboard` | Status counts, pending approvals, recently updated contracts and unread count for the signed-in user |
| GET | `/api/notifications?unread=` | The signed-in user's notifications; optionally filter by unread (`true` or `false`) |
| POST | `/api/notifications/{id}/read` | Mark the user's notification read |
| POST | `/api/notifications/read-all` | Mark all the user's notifications read and return the updated count |
| POST | `/api/contracts` | Requester creates a STANDALONE or MASTER contract in Draft (201) |
| PUT | `/api/contracts/{id}` | Owner edits a Draft |
| DELETE | `/api/contracts/{id}` | Owner deletes a Draft that was never submitted (204) |

Notifications appear on the dashboard and in the top bar. The unread count refreshes on
navigation, window focus, and every 30 seconds. Opening a notification marks it read before
opening its contract; approval events create notifications in the same transaction.

### Signing in (US-10)

Set `AUTH_SECRET` in `.env` (see `backend/.env.example`), then sign in with a seeded email:

```bash
curl -s -X POST localhost:8000/api/auth/login -H 'Content-Type: application/json' \
     -d '{"email": "requester1@northstar.test"}'
# {"access_token": "eyJ...", "token_type": "bearer", "user": {...}}
```

Send the token on every other `/api` call as `Authorization: Bearer <access_token>` (in Swagger,
use **Authorize**). The token identifies the user; the role is always re-read from the database.

- No or invalid token: 401. Expired token: 401 `TOKEN_EXPIRED` (lifetime: `AUTH_TOKEN_HOURS`, default 8).
- Role not allowed: 403, and a `DENIED` row is written to `audit_log`; nothing else changes.
- Action not valid for the contract's status: 409 with a clear message.
- New routers are registered in `main.py` with the `get_current_user` dependency, so no `/api`
  route is reachable without a token. Use `deps.require_role(..., action=...)` for single-role
  endpoints and `audit.deny(...)` for refusals inside services.

Errors always use `{"error": {"code", "message", "status"}}`.
