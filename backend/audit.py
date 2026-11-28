"""audit.py: every refused action writes a DENIED audit row before its error is raised."""
from typing import Optional
from uuid import UUID

import repository
from errors import DomainError


def deny(actor_id: UUID, action: str, error: DomainError,
         contract_id: Optional[UUID] = None, status: Optional[str] = None) -> DomainError:
    """Record the refusal and hand the error back, so callers write `raise audit.deny(...)`."""
    repository.record_denied(contract_id, actor_id, action, status, error.code, error.message)
    return error
