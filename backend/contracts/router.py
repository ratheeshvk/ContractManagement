"""router.py: thin endpoints. Receive the request, delegate to the service."""
from fastapi import APIRouter, Depends, Response

from deps import get_current_user, require_role  # US-10 (temporary stub until the real one lands)

from . import service
from .models import ContractCreate, ContractResponse, ContractUpdate, SupplierResponse

router = APIRouter(prefix="/api", tags=["US-01 contract request"])


@router.get("/suppliers", response_model=list[SupplierResponse])
def get_suppliers(_user=Depends(get_current_user)):
    return service.list_suppliers()


@router.post("/contracts", response_model=ContractResponse, status_code=201)
def create_contract(contract: ContractCreate, user=Depends(require_role("BUSINESS_OWNER"))):
    return service.create_contract(contract, user.user_id)


@router.put("/contracts/{contract_id}", response_model=ContractResponse)
def update_contract(contract_id: int, contract: ContractUpdate,
                    user=Depends(require_role("BUSINESS_OWNER"))):
    return service.update_contract(contract_id, contract, user.user_id)


@router.delete("/contracts/{contract_id}", status_code=204)
def delete_contract(contract_id: int, user=Depends(require_role("BUSINESS_OWNER"))):
    service.delete_contract(contract_id, user.user_id)
    return Response(status_code=204)
