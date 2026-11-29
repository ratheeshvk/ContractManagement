"""models.py: US-11 response shapes (Pydantic). No logic, no SQL."""
from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel

Result = Literal["ALLOWED", "DENIED"]


class Person(BaseModel):
    id: UUID
    name: str


class AuditEntry(BaseModel):
    """One audit_log row: who, what, when, status before and after, allowed or denied."""
    id: int
    contract_id: Optional[UUID]
    contract_number: Optional[str]  # None when the contract was deleted or the action had none
    actor: Person
    action: str
    from_status: Optional[str]
    to_status: Optional[str]
    result: Result
    detail: dict[str, Any]  # e.g. step, comment, or the error code of a refusal
    created_at: datetime
