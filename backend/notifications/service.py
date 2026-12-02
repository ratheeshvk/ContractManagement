"""Notification ownership rules."""

from typing import Optional
from uuid import UUID

from deps import CurrentUser
from errors import ForbiddenError, NotFoundError

from . import repository


def list_notifications(user: CurrentUser, unread: Optional[bool]) -> list[dict]:
    return repository.list_for(user.user_id, unread)


def mark_read(notification_id: UUID, user: CurrentUser) -> dict:
    row, exists = repository.mark_read(notification_id, user.user_id)
    if row is not None:
        return row
    if exists:
        raise ForbiddenError("NOT_NOTIFICATION_RECIPIENT", "This notification belongs to another user")
    raise NotFoundError("NOTIFICATION_NOT_FOUND", "Notification not found")


def mark_all_read(user: CurrentUser) -> dict:
    return {"updated": repository.mark_all_read(user.user_id)}
