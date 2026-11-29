"""router.py: thin endpoints. Receive the request, delegate to the service.
Role, owner and status checks live in the service so that refusals are audited.
main.py requires a valid token for every route here."""
from uuid import UUID

from fastapi import APIRouter, Depends, Response

from deps import CurrentUser, get_current_user, require_role

from . import service
from .models import ContractCreate, ContractResponse, ContractUpdate, SupplierResponse

router = APIRouter(prefix="/api", tags=["US-01 contract request"])


@router.get("/suppliers", response_model=list[SupplierResponse])
def get_suppliers():
    return service.list_suppliers()


@router.post("/contracts", response_model=ContractResponse, status_code=201)
def create_contract(contract: ContractCreate, user: CurrentUser = Depends(get_current_user)):
    return service.create_contract(contract, user)


@router.put("/contracts/{contract_id}", response_model=ContractResponse)
def update_contract(contract_id: UUID, contract: ContractUpdate,
                    user: CurrentUser = Depends(get_current_user)):
    return service.update_contract(contract_id, contract, user)


@router.delete("/contracts/{contract_id}", status_code=204)
def delete_contract(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    service.delete_contract(contract_id, user)
    return Response(status_code=204)

@router.post("/contracts/{contract_id}/execute", response_model=ContractResponse,
             tags=["US-07 contract execution"])
def execute_contract(contract_id: UUID,
                     user: CurrentUser = Depends(require_role("PROCUREMENT", action="EXECUTE"))):
    return service.execute_contract(contract_id, user)