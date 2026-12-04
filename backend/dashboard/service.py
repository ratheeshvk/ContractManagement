"""Assemble the current user's dashboard from existing read services."""

from typing import get_args

from contracts import service as contracts_service
from deps import CurrentUser
from tracker import repository as tracker_repository
from tracker import service as tracker_service
from tracker.models import Status

from . import repository

ENDING_WINDOW_DAYS = 90


def get_dashboard(user: CurrentUser) -> dict:
    counts = dict.fromkeys(get_args(Status), 0)
    counts.update(
        tracker_repository.count_by_status(
            user.user_id, tracker_service.sees_all(user)
        )
    )
    pending = (
        contracts_service.list_pending_approvals(user)
        if user.role in ("PROCUREMENT", "LEGAL", "FINANCE")
        else []
    )
    return {
        "unread_notifications": repository.unread_count(user.user_id),
        "counts_by_status": counts,
        "my_pending": pending,
        "recent_contracts": tracker_service.list_contracts(user, limit=10),
        "ending_soon": repository.ending_soon(
            user.user_id, tracker_service.sees_all(user), ENDING_WINDOW_DAYS
        ),
    }
