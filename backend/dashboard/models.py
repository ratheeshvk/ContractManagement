"""Response models for the work dashboard."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from tracker.models import ContractSummary


class PendingApproval(BaseModel):
    id: UUID
    contract_id: UUID
    contract_number: str
    title: str
    supplier_name: str
    round: int
    step: str
    decision: str
    created_at: datetime


class Dashboard(BaseModel):
    unread_notifications: int
    counts_by_status: dict[str, int]
    my_pending: list[PendingApproval]
    recent_contracts: list[ContractSummary]
