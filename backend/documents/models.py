"""models.py: request / response structure for US-02. No logic, no SQL."""
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

AccessRole = Literal["ALL", "LEGAL", "FINANCE"]


class UploaderSummary(BaseModel):
    id: UUID
    name: str


class DocumentResponse(BaseModel):
    id: UUID
    contract_id: UUID
    version: int
    file_name: str
    access_role: str
    is_current: bool
    status: Literal["CURRENT", "SUPERSEDED"]
    uploaded_by: UploaderSummary
    uploaded_at: datetime