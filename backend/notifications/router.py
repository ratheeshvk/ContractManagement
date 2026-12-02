"""US-13 notification endpoints."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends

from deps import CurrentUser, get_current_user

from . import service
from .models import Notification, ReadAllResult

router = APIRouter(prefix="/api/notifications", tags=["US-13 notifications"])


@router.get("", response_model=list[Notification])
def list_notifications(
    unread: Optional[bool] = None,
    user: CurrentUser = Depends(get_current_user),
):
    return service.list_notifications(user, unread)


@router.post("/read-all", response_model=ReadAllResult)
def mark_all_read(user: CurrentUser = Depends(get_current_user)):
    return service.mark_all_read(user)


@router.post("/{notification_id}/read", response_model=Notification)
def mark_read(notification_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.mark_read(notification_id, user)
