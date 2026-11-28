"""Pydantic models — request/response schemas for the API."""

from pydantic import BaseModel


class HealthStatus(BaseModel):
    status: str
