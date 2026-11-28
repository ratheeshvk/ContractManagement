"""US-10 login, token checks and role guard, with the repository mocked: no database needed."""
import os
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

import repository
from auth import tokens
from deps import CurrentUser, require_role
from errors import install_error_handlers

LEGAL = {"id": uuid4(), "name": "Ravi Kumar", "email": "legal@northstar.test", "role": "LEGAL"}


@pytest.fixture
def users(monkeypatch):
    """Mocked users table: tests add rows; get_user / get_user_by_email read from it."""
    rows = {LEGAL["id"]: LEGAL}
    monkeypatch.setattr(repository, "get_user", lambda uid: rows.get(uid))
    monkeypatch.setattr(repository, "get_user_by_email",
                        lambda email: next((u for u in rows.values() if u["email"] == email), None))
    return rows


@pytest.fixture
def denied(monkeypatch):
    calls = []
    monkeypatch.setattr(repository, "record_denied",
                        lambda cid, uid, action, status, code, msg: calls.append((cid, uid, action, code)))
    return calls


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_login_returns_a_token_with_user_id_and_role(client, users):
    r = client.post("/api/auth/login", json={"email": "  Legal@Northstar.TEST "})
    assert r.status_code == 200
    body = r.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == {**LEGAL, "id": str(LEGAL["id"])}
    claims = jwt.decode(body["access_token"], os.environ["AUTH_SECRET"], algorithms=["HS256"])
    assert claims["sub"] == str(LEGAL["id"]) and claims["role"] == "LEGAL"


def test_login_with_unknown_email_is_401(client, users):
    r = client.post("/api/auth/login", json={"email": "nobody@northstar.test"})
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "INVALID_LOGIN"


def test_me_returns_the_caller(client, users):
    r = client.get("/api/me", headers=bearer(tokens.issue(LEGAL["id"], "LEGAL")))
    assert r.status_code == 200
    assert r.json() == {**LEGAL, "id": str(LEGAL["id"])}


def test_role_comes_from_the_database_not_the_token(client, users):
    r = client.get("/api/me", headers=bearer(tokens.issue(LEGAL["id"], "PROCUREMENT")))
    assert r.json()["role"] == "LEGAL"


@pytest.mark.parametrize("method,path", [
    ("get", "/api/me"), ("get", "/api/suppliers"), ("post", "/api/contracts"),
    ("put", f"/api/contracts/{uuid4()}"), ("delete", f"/api/contracts/{uuid4()}"),
])
def test_no_token_is_401_on_every_route(client, users, method, path):
    r = getattr(client, method)(path)
    assert r.status_code == 401
    assert r.json() == {"error": {"code": "UNAUTHENTICATED", "message": "Sign in to continue",
                                  "status": 401}}


@pytest.mark.parametrize("headers", [
    {"Authorization": "Bearer not-a-jwt"},
    {"Authorization": "Basic dXNlcjpwYXNz"},
    bearer(jwt.encode({"sub": str(LEGAL["id"]), "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
                      "a-different-secret-that-is-at-least-32-bytes", algorithm="HS256")),
    bearer(jwt.encode({"sub": "not-a-uuid", "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
                      os.environ["AUTH_SECRET"], algorithm="HS256")),
    {"X-User-Id": "11111111-0000-0000-0000-000000000004"},
], ids=["garbage", "wrong-scheme", "wrong-secret", "bad-subject", "old-header"])
def test_invalid_credentials_are_401(client, users, headers):
    r = client.get("/api/me", headers=headers)
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "UNAUTHENTICATED"


def test_expired_token_is_401(client, users):
    expired = jwt.encode({"sub": str(LEGAL["id"]), "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
                         os.environ["AUTH_SECRET"], algorithm="HS256")
    r = client.get("/api/me", headers=bearer(expired))
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "TOKEN_EXPIRED"


def test_token_for_a_removed_user_is_401(client, users):
    r = client.get("/api/me", headers=bearer(tokens.issue(uuid4(), "LEGAL")))
    assert r.status_code == 401


def test_wrong_role_on_a_contract_action_is_403_and_audited(client, users, denied):
    r = client.post("/api/contracts", headers=bearer(tokens.issue(LEGAL["id"], "LEGAL")), json={
        "supplier_id": str(uuid4()), "title": "x", "contract_type": "SUPPLY", "value_usd": 1,
        "start_date": "2027-01-01", "end_date": "2027-12-31"})
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "ROLE_NOT_ALLOWED"
    assert denied == [(None, LEGAL["id"], "CREATE", "ROLE_NOT_ALLOWED")]


# require_role on a tiny app, as later stories will use it (e.g. execute → Procurement only).
_guarded = FastAPI()
install_error_handlers(_guarded)


@_guarded.post("/contracts/{contract_id}/execute")
def _execute(contract_id: str, user: CurrentUser = Depends(require_role("PROCUREMENT", action="EXECUTE"))):
    return {"by": user.role}


def test_require_role_refuses_with_403_and_writes_a_denied_row(users, denied):
    contract_id = uuid4()
    r = TestClient(_guarded).post(f"/contracts/{contract_id}/execute",
                                  headers=bearer(tokens.issue(LEGAL["id"], "LEGAL")))
    assert r.status_code == 403
    assert r.json()["error"] == {"code": "ROLE_NOT_ALLOWED", "message": "Legal users cannot execute here",
                                 "status": 403}
    assert denied == [(contract_id, LEGAL["id"], "EXECUTE", "ROLE_NOT_ALLOWED")]


def test_require_role_lets_the_allowed_role_through(users, denied):
    procurement = {"id": uuid4(), "name": "Dana Lee", "email": "procurement@northstar.test",
                   "role": "PROCUREMENT"}
    users[procurement["id"]] = procurement
    r = TestClient(_guarded).post(f"/contracts/{UUID(int=1)}/execute",
                                  headers=bearer(tokens.issue(procurement["id"], "PROCUREMENT")))
    assert r.status_code == 200 and r.json() == {"by": "PROCUREMENT"}
    assert denied == []
