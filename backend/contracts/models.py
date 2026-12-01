"""models.py: request / response structure (Pydantic). No logic, no SQL.
Field names match the Solution Design and the contracts table."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, ValidationInfo, field_validator


class ContractCreate(BaseModel):
    contract_kind: Literal["STANDALONE", "MASTER"] = "STANDALONE"
    supplier_id: UUID
    title: str = Field(min_length=1, max_length=200)
    contract_type: str = Field(min_length=1, max_length=50)
    value_usd: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    value_ceiling_usd: Optional[Decimal] = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    start_date: date
    end_date: date
    notice_days: int = Field(default=0, ge=0, le=3650)
    auto_renew: bool = False

    @field_validator("end_date")
    @classmethod
    def _dates_in_order(cls, end_date: date, info: ValidationInfo) -> date:
        start_date = info.data.get("start_date")
        if start_date is not None and end_date < start_date:
            raise ValueError("end_date must be on or after start_date")
        return end_date


ContractUpdate = ContractCreate  # PUT replaces every editable field of a Draft


class OwnerSummary(BaseModel):
    id: UUID
    name: str


class ContractResponse(BaseModel):
    id: UUID
    contract_number: str
    contract_kind: str
    status: str
    round: int
    supplier_id: UUID
    title: str
    contract_type: str
    value_usd: Decimal
    value_ceiling_usd: Optional[Decimal]
    start_date: date
    end_date: date
    notice_days: int
    auto_renew: bool
    owner: OwnerSummary
    executed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class SupplierResponse(BaseModel):
    id: UUID
    name: str
    category: Optional[str]

class PendingApprovalResponse(BaseModel):
    id: UUID
    contract_id: UUID
    contract_number: str
    title: str
    supplier_name: str
    round: int
    step: str
    decision: str
    created_at: datetime

class TransitionResult(BaseModel):
    id: UUID
    contract_number: str
    status: str
    round: int