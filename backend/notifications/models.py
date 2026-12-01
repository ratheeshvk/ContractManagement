"""Notification API response shapes."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class Notification(BaseModel):
    id: UUID
    type: str
    contract_id: Optional[UUID]
    contract_number: Optional[str]
    message: str
    is_read: bool
    created_at: datetime
    read_at: Optional[datetime]


class ReadAllResult(BaseModel):
    updated: int
