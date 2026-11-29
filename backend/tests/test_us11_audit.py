"""US-11 audit trail rules, with the repository mocked: no database needed."""
from datetime import date, datetime, timezone
from uuid import uuid4

import pytest

import audit
import repository
from audit_trail import service
from auth import tokens
from deps import CurrentUser
from errors import BusinessRuleError, ForbiddenError, NotFoundError

OWNER = CurrentUser(user_id=uuid4(), role="REQUESTER", full_name="Arun Kumar")
OTHER_REQUESTER = CurrentUser(user_id=uuid4(), role="REQUESTER", full_name="Neha Patel")
AUDITOR = CurrentUser(user_id=uuid4(), role="AUDITOR", full_name="Sam Wilson")
LEGAL = CurrentUser(user_id=uuid4(), role="LEGAL", full_name="Ravi Kumar")
CONTRACT_ID = uuid4()


def entry(action, result="ALLOWED", **detail):
    return {"id": 1, "contract_id": CONTRACT_ID, "contract_number": "NS-1006",
            "actor": {"id": OWNER.user_id, "name": OWNER.full_name}, "action": action,
            "from_status": "DRAFT", "to_status": "PROCUREMENT_REVIEW", "result": result,
            "detail": detail, "created_at": datetime(2026, 11, 20, tzinfo=timezone.utc)}


@pytest.fixture
def repo(monkeypatch):
    calls = {"denied": [], "searched": [],
             "contract": {"id": CONTRACT_ID, "contract_number": "NS-1006",
                          "owner_id": OWNER.user_id, "status": "REJECTED"},
             "entries": [entry("CREATE"), entry("SUBMIT")]}
    monkeypatch.setattr(audit.repository, "record_denied",
                        lambda cid, uid, action, status, code, msg:
                        calls["denied"].append((cid, action, code)))
    monkeypatch.setattr(service.repository, "find_contract_owner", lambda cid: calls["contract"])
    monkeypatch.setattr(service.repository, "entries_for_contract", lambda cid: calls["entries"])
    monkeypatch.setattr(service.repository, "search_entries",
                        lambda since, before, result, cid, limit, offset:
                        calls["searched"].append((since, before, result, cid, limit, offset))
                        or calls["entries"])
    return calls


@pytest.mark.parametrize("user", [OWNER, AUDITOR])
def test_owner_and_auditor_read_the_contract_trail(repo, user):
    assert service.contract_trail(CONTRACT_ID, user) == repo["entries"]
    assert repo["denied"] == []


def test_another_requester_gets_404_so_the_contract_stays_hidden_and_is_audited(repo):
    with pytest.raises(NotFoundError) as err:
        service.contract_trail(CONTRACT_ID, OTHER_REQUESTER)
    assert err.value.code == "CONTRACT_NOT_FOUND"
    assert repo["denied"] == [(CONTRACT_ID, "VIEW_AUDIT", "CONTRACT_NOT_FOUND")]


def test_a_reviewer_is_refused_with_403_and_audited(repo):
    with pytest.raises(ForbiddenError) as err:
        service.contract_trail(CONTRACT_ID, LEGAL)
    assert err.value.code == "NOT_OWNER_OR_AUDITOR"
    assert repo["denied"] == [(CONTRACT_ID, "VIEW_AUDIT", "NOT_OWNER_OR_AUDITOR")]


def test_trail_of_a_missing_contract_is_404(repo):
    repo["contract"] = None
    with pytest.raises(NotFoundError):
        service.contract_trail(CONTRACT_ID, AUDITOR)


def test_search_turns_the_day_range_into_an_inclusive_utc_window(repo):
    service.search(date(2026, 11, 1), date(2026, 11, 3), "DENIED", CONTRACT_ID)
    assert repo["searched"] == [(datetime(2026, 11, 1, tzinfo=timezone.utc),
                                 datetime(2026, 11, 4, tzinfo=timezone.utc), "DENIED", CONTRACT_ID,
                                 50, 0)]


def test_search_without_filters_passes_none_and_the_first_page(repo):
    service.search()
    assert repo["searched"] == [(None, None, None, None, 50, 0)]


def test_search_with_from_after_to_is_400(repo):
    with pytest.raises(BusinessRuleError) as err:
        service.search(date(2026, 11, 5), date(2026, 11, 1))
    assert err.value.code == "INVALID_DATE_RANGE"
    assert repo["searched"] == []


# The real endpoints, end to end through the router (repository still mocked).
def as_user(monkeypatch, user):
    row = {"id": user.user_id, "name": user.full_name, "email": None, "role": user.role}
    monkeypatch.setattr(repository, "get_user", lambda uid: row if uid == user.user_id else None)
    return {"Authorization": f"Bearer {tokens.issue(user.user_id, user.role)}"}


def test_contract_audit_endpoint_returns_every_field(client, monkeypatch, repo):
    repo["entries"] = [entry("REJECT", step="LEGAL", comment="Liability cap missing")]
    r = client.get(f"/api/contracts/{CONTRACT_ID}/audit", headers=as_user(monkeypatch, AUDITOR))
    assert r.status_code == 200, r.text
    row = r.json()[0]
    assert set(row) == {"id", "contract_id", "contract_number", "actor", "action", "from_status",
                        "to_status", "result", "detail", "created_at"}
    assert row["actor"]["name"] == "Arun Kumar"
    assert row["detail"] == {"step": "LEGAL", "comment": "Liability cap missing"}


def test_search_endpoint_is_auditor_only_and_audited(client, monkeypatch, repo):
    r = client.get("/api/audit", headers=as_user(monkeypatch, LEGAL))
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "ROLE_NOT_ALLOWED"
    assert repo["denied"] == [(None, "VIEW_AUDIT", "ROLE_NOT_ALLOWED")]
    assert repo["searched"] == []


def test_search_endpoint_reads_the_from_and_to_query_names(client, monkeypatch, repo):
    r = client.get(f"/api/audit?from=2026-11-01&to=2026-11-01&result=DENIED&contract_id={CONTRACT_ID}",
                   headers=as_user(monkeypatch, AUDITOR))
    assert r.status_code == 200, r.text
    assert repo["searched"] == [(datetime(2026, 11, 1, tzinfo=timezone.utc),
                                 datetime(2026, 11, 2, tzinfo=timezone.utc), "DENIED", CONTRACT_ID,
                                 50, 0)]


def test_search_endpoint_passes_the_page(client, monkeypatch, repo):
    r = client.get("/api/audit?limit=10&offset=20", headers=as_user(monkeypatch, AUDITOR))
    assert r.status_code == 200, r.text
    assert repo["searched"] == [(None, None, None, None, 10, 20)]


@pytest.mark.parametrize("query", ["limit=0", "limit=201", "offset=-1"])
def test_search_endpoint_rejects_a_bad_page_with_400(client, monkeypatch, repo, query):
    r = client.get(f"/api/audit?{query}", headers=as_user(monkeypatch, AUDITOR))
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"
    assert repo["searched"] == []


def test_search_endpoint_rejects_an_unknown_result_with_400(client, monkeypatch, repo):
    r = client.get("/api/audit?result=MAYBE", headers=as_user(monkeypatch, AUDITOR))
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_audit_endpoints_require_a_token(client):
    assert client.get("/api/audit").status_code == 401
    assert client.get(f"/api/contracts/{CONTRACT_ID}/audit").status_code == 401


@pytest.mark.parametrize("method,path", [
    ("put", "/api/audit"), ("delete", "/api/audit"), ("post", "/api/audit"),
    ("put", f"/api/contracts/{CONTRACT_ID}/audit"), ("delete", f"/api/contracts/{CONTRACT_ID}/audit"),
])
def test_there_is_no_way_to_edit_or_delete_audit_entries(client, monkeypatch, method, path):
    r = client.request(method.upper(), path, headers=as_user(monkeypatch, AUDITOR))
    assert r.status_code == 405
