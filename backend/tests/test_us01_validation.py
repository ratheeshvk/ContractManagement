"""US-01 validation tests: no database needed.
Run from backend/:  pytest tests/test_us01_validation.py -q
(add an empty tests/__init__.py or set pythonpath=. in pytest.ini if 'app' is not found)"""
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.contracts.models import ContractCreate
from backend.contracts.service import calculate_notice_deadline
from backend.errors import install_error_handlers

VALID = {
    "contract_kind": "MASTER", "supplier_id": 1, "title": "Apex Managed Services",
    "contract_type": "SERVICE", "value_usd": 250000,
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
    assert "end_date" in r.json()["error"]["message"]


@pytest.mark.parametrize("field,bad", [("value_usd", -5), ("notice_days", -1), ("contract_kind", "CHILD")])
def test_bad_values_return_400(field, bad):
    assert client.post("/echo", json={**VALID, field: bad}).status_code == 400


def test_notice_deadline_is_end_date_minus_notice_days():
    assert calculate_notice_deadline(date(2027, 12, 31), 60) == date(2027, 11, 1)
    assert calculate_notice_deadline(date(2027, 12, 31), 0) is None
