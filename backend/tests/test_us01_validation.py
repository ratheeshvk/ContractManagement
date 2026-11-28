"""US-01 validation tests: no database needed."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from contracts.models import ContractCreate
from errors import install_error_handlers

VALID = {
    "contract_kind": "MASTER", "supplier_id": "22222222-0000-0000-0000-000000000001",
    "title": "Apex Managed Services", "contract_type": "MANAGED_SERVICES", "value_usd": 250000,
    "start_date": "2027-01-01", "end_date": "2027-12-31", "notice_days": 60, "auto_renew": True,
}

# A tiny app that uses the real model + real error handler, without touching the DB.
_app = FastAPI()
install_error_handlers(_app)


@_app.post("/echo")
def _echo(contract: ContractCreate):
    return {"ok": True}


client = TestClient(_app)


def test_valid_body_is_accepted():
    assert client.post("/echo", json=VALID).status_code == 200


def test_missing_title_returns_400_and_names_the_field():
    body = {k: v for k, v in VALID.items() if k != "title"}
    r = client.post("/echo", json=body)
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"
    assert any(f["field"] == "title" for f in r.json()["error"]["fields"])


def test_end_before_start_returns_400():
    r = client.post("/echo", json={**VALID, "start_date": "2027-06-01", "end_date": "2027-01-01"})
    assert r.status_code == 400
    assert r.json()["error"]["fields"][0]["field"] == "end_date"


@pytest.mark.parametrize("field,bad", [
    ("value_usd", -5), ("notice_days", -1), ("contract_kind", "CHILD"), ("supplier_id", "1"),
])
def test_bad_values_return_400(field, bad):
    assert client.post("/echo", json={**VALID, field: bad}).status_code == 400
