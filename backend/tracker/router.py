"""router.py: US-08 read-only endpoints. Thin: receive the request, delegate to the service.
main.py requires a valid token for every route here."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends

from deps import CurrentUser, get_current_user

from . import service
from .models import ContractDetail, ContractSummary, Kind, Status, Tracker

router = APIRouter(prefix="/api", tags=["US-08 contract tracker"])


@router.get("/contracts", response_model=list[ContractSummary])
def list_contracts(status: Optional[Status] = None, kind: Optional[Kind] = None,
                   user: CurrentUser = Depends(get_current_user)):
    return service.list_contracts(user, status, kind)


@router.get("/contracts/{contract_id}", response_model=ContractDetail)
def get_contract(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.get_contract(contract_id, user)


@router.get("/contracts/{contract_id}/tracker", response_model=Tracker)
def get_tracker(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.get_tracker(contract_id, user)