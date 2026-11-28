"""models.py: request / response structure (Pydantic). No logic, no SQL.
API field names follow the user story (title, end_date, notice_days);
repository.py maps them to the database columns."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

class ContractCreate(BaseModel):
    contract_kind: Literal["STANDALONE", "MASTER"] = "STANDALONE"
    supplier_id: int
    title: str = Field(min_length=1, max_length=200)
    contract_type: str = Field(min_length=1, max_length=100)
    value_usd: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    start_date: date
    end_date: date
    notice_days: int = Field(default=0, ge=0, le=3650)
    auto_renew: bool = False

    @model_validator(mode="after")
    def _dates_in_order(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


ContractUpdate = ContractCreate  # PUT replaces every editable field of a Draft


class ContractResponse(BaseModel):
    contract_id: int
    contract_number: str
    contract_kind: str
    status: str
    round: int
    supplier_id: int
    title: str
    contract_type: Optional[str]
    value_usd: Decimal
    start_date: Optional[date]
    end_date: date
    notice_days: Optional[int]
    notice_deadline: Optional[date]
    auto_renew: bool
    owner_id: int
    owner_name: str
    created_at: datetime
    updated_at: datetime


class SupplierResponse(BaseModel):
    supplier_id: int
    supplier_name: str
