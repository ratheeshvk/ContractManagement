"""Shared fixtures. The repository is always mocked, so no database is required."""

import os

os.environ.setdefault("AUTH_SECRET", "test-only-secret-that-is-at-least-32-bytes-long")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402


@pytest.fixture
def client():
    return TestClient(app)
