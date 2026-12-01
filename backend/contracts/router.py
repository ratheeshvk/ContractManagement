
"""router.py: thin endpoints. Receive the request, delegate to the service.
Role, owner and status checks live in the service so that refusals are audited.
main.py requires a valid token for every route here."""

from uuid import UUID

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel

from deps import CurrentUser, get_current_user, require_role

from . import service
from .models import (
    ContractCreate,
    ContractResponse,
    ContractUpdate,
    SupplierResponse,
    TransitionResult,
)


router = APIRouter(prefix="/api", tags=["Contracts"])


# -------------------------
# US-01: Contract requests
# -------------------------

@router.get("/suppliers", response_model=list[SupplierResponse])
def get_suppliers():
    return service.list_suppliers()


@router.post("/contracts", response_model=ContractResponse, status_code=201)
def create_contract(
    contract: ContractCreate,
    user: CurrentUser = Depends(get_current_user),
):
    return service.create_contract(contract, user)


@router.put("/contracts/{contract_id}", response_model=ContractResponse)
def update_contract(
    contract_id: UUID,
    contract: ContractUpdate,
    user: CurrentUser = Depends(get_current_user),
):
    return service.update_contract(contract_id, contract, user)


@router.delete("/contracts/{contract_id}", status_code=204)
def delete_contract(
    contract_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    service.delete_contract(contract_id, user)
    return Response(status_code=204)


# -------------------------
# US-04: Procurement review
# -------------------------

class RejectRequest(BaseModel):
    comment: str


@router.get("/approvals/pending")
def get_pending_approvals(
    user: CurrentUser = Depends(get_current_user),
):
    return service.list_pending_approvals(user)


@router.post("/contracts/{contract_id}/approve")
def approve_contract(
    contract_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    return service.approve_contract(contract_id, user)


@router.post("/contracts/{contract_id}/reject")
def reject_contract(
    contract_id: UUID,
    request: RejectRequest,
    user: CurrentUser = Depends(get_current_user),
):
    return service.reject_contract(contract_id, request.comment, user)


# -------------------------
# US-06: Reject, revise, resubmit
# -------------------------

@router.post(
    "/contracts/{contract_id}/revise",
    response_model=TransitionResult,
    tags=["US-06 reject, revise and resubmit"],
)
def revise_contract(
    contract_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    return service.revise_contract(contract_id, user)


# -------------------------
# US-07: Contract execution
# -------------------------

@router.post(
    "/contracts/{contract_id}/execute",
    response_model=ContractResponse,
    tags=["US-07 contract execution"],
)
def execute_contract(
    contract_id: UUID,
    user: CurrentUser = Depends(require_role("PROCUREMENT", action="EXECUTE")),
):
    return service.execute_contract(contract_id, user)
