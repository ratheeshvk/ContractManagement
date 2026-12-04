"""Response models for the work dashboard."""

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel

from tracker.models import ContractSummary, Person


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


class EndingContract(BaseModel):
    """An Active contract whose term ends soon: it auto-renews, or it expires."""
    id: UUID
    contract_number: str
    title: str
    supplier: str
    owner: Person
    end_date: date
    notice_days: int
    auto_renew: bool
    notice_date: date  # last day to give notice: end_date - notice_days
    days_left: int  # whole days from today until end_date


class Dashboard(BaseModel):
    unread_notifications: int
    counts_by_status: dict[str, int]
    my_pending: list[PendingApproval]
    recent_contracts: list[ContractSummary]
    ending_soon: list[EndingContract]
