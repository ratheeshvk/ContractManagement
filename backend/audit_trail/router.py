"""router.py: US-11 read-only audit endpoints. Thin: receive the request, delegate to the service.
There are deliberately no write endpoints: the audit trail cannot be edited or deleted.
main.py requires a valid token for every route here."""
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from deps import CurrentUser, get_current_user, require_role

from . import service
from .models import AuditEntry, Result

router = APIRouter(prefix="/api", tags=["US-11 audit trail"])


@router.get("/contracts/{contract_id}/audit", response_model=list[AuditEntry])
def get_contract_audit(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.contract_trail(contract_id, user)


@router.get("/audit", response_model=list[AuditEntry])
def search_audit(date_from: Optional[date] = Query(None, alias="from"),
                 date_to: Optional[date] = Query(None, alias="to"),
                 result: Optional[Result] = None,
                 contract_id: Optional[UUID] = None,
                 _: CurrentUser = Depends(require_role("AUDITOR", action=service.VIEW_ACTION))):
    return service.search(date_from, date_to, result, contract_id)
