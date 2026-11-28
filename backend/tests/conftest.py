"""Shared fixtures. The repository is always mocked, so no database is required."""

import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture
def client():
    return TestClient(app)
