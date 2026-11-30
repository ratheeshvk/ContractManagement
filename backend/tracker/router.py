"""router.py: US-08 read-only endpoints. Thin: receive the request, delegate to the service.
main.py requires a valid token for every route here."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from deps import CurrentUser, get_current_user

from . import service
from .models import ContractDetail, ContractSummary, Kind, Status, Tracker

router = APIRouter(prefix="/api", tags=["US-08 contract tracker"])


@router.get("/contracts", response_model=list[ContractSummary])
def list_contracts(status: Optional[Status] = None, kind: Optional[Kind] = None,
                   limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                   user: CurrentUser = Depends(get_current_user)):
    """One page of contracts: `limit` (1-200, default 50) rows, skipping the first `offset`."""
    return service.list_contracts(user, status, kind, limit, offset)


@router.get("/contracts/{contract_id}", response_model=ContractDetail)
def get_contract(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.get_contract(contract_id, user)


@router.get("/contracts/{contract_id}/tracker", response_model=Tracker)
def get_tracker(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.get_tracker(contract_id, user)