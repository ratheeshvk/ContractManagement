"""router.py: thin endpoint for US-03. Receive the request, delegate to the service.
Role, owner, status and document checks live in the service so that refusals are audited.
main.py requires a valid token for every route here."""
from uuid import UUID

from fastapi import APIRouter, Depends

from contracts.models import ContractResponse
from deps import CurrentUser, get_current_user

from . import service

router = APIRouter(prefix="/api", tags=["US-03 submit for approval"])


@router.post("/contracts/{contract_id}/submit", response_model=ContractResponse)
def submit_contract(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.submit_contract(contract_id, user)
