"""US-12 dashboard endpoint."""

from fastapi import APIRouter, Depends

from deps import CurrentUser, get_current_user

from . import service
from .models import Dashboard


router = APIRouter(prefix="/api", tags=["US-12 dashboard"])


@router.get("/dashboard", response_model=Dashboard)
def get_dashboard(user: CurrentUser = Depends(get_current_user)):
    return service.get_dashboard(user)
