"""models.py: US-08 response shapes (Pydantic). No logic, no SQL."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

Status = Literal["DRAFT", "PROCUREMENT_REVIEW", "LEGAL_FINANCE_REVIEW",
                 "APPROVED", "ACTIVE", "REJECTED"]
Kind = Literal["STANDALONE", "MASTER", "CHILD"]


class Person(BaseModel):
    id: UUID
    name: str


class ParentSummary(BaseModel):
    id: UUID
    contract_number: str


class Holder(BaseModel):
    """Who the contract is with now: one PENDING step of the current round."""
    step: str
    role: str
    user: Optional[str]  # None when the step is not assigned to one person


class ApprovalStep(BaseModel):
    round: int
    step: str
    decision: str  # PENDING, APPROVED or REJECTED
    by: Optional[str]  # who decided; None while PENDING
    at: Optional[datetime]  # when they decided
    comment: Optional[str]  # the reason, for a rejection


class ContractSummary(BaseModel):
    """One row of the contract list."""
    id: UUID
    contract_number: str
    contract_kind: str
    title: str
    supplier: str
    owner: Person
    status: str
    value_usd: Decimal
    holders: list[Holder] = Field(serialization_alias="with")
    waiting_days: Optional[int]
    updated_at: datetime


class ContractDetail(BaseModel):
    id: UUID
    contract_number: str
    contract_kind: str
    status: str
    round: int
    title: str
    contract_type: str
    supplier: Person
    owner: Person
    parent: Optional[ParentSummary]
    value_usd: Decimal
    value_ceiling_usd: Optional[Decimal]
    start_date: date
    end_date: date
    notice_days: int
    auto_renew: bool
    executed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime


class Tracker(BaseModel):
    id: UUID
    contract_number: str
    contract_kind: str
    title: str
    status: str
    round: int
    holders: list[Holder] = Field(serialization_alias="with")
    waiting_days: Optional[int]
    approvals: list[ApprovalStep]  # the current round
    history: list[ApprovalStep]  # earlier rounds, newest first
    parent: Optional[ParentSummary]