"""service.py: business rules for US-02. No SQL, no HTTP.
Every refused action is written to the audit trail before the error is raised."""
from pathlib import Path
from typing import BinaryIO, Optional
from uuid import UUID

import audit
from contracts import repository as contract_repository
from deps import CurrentUser
from errors import BusinessRuleError, ConflictError, DomainError, ForbiddenError, NotFoundError

from . import repository, storage


def can_see_document(role: str, access_role: str) -> bool:
    """A document marked LEGAL or FINANCE is for that role only; ALL is for everyone."""
    return access_role == "ALL" or access_role == role


def _deny(user: CurrentUser, action: str, error: DomainError,
          contract_id: Optional[UUID] = None, status: Optional[str] = None) -> DomainError:
    return audit.deny(user.user_id, action, error, contract_id, status)


def _validate_file(file_name: str, content: bytes) -> None:
    if not file_name:
        raise BusinessRuleError("FILE_REQUIRED", "Choose a file to upload")
    if storage.extension_of(file_name) not in storage.ALLOWED_EXTENSIONS:
        raise BusinessRuleError("FILE_TYPE_NOT_ALLOWED", "Only PDF, DOC and DOCX files can be uploaded")
    if not content:
        raise BusinessRuleError("FILE_EMPTY", "The file is empty")
    if len(content) > storage.max_upload_bytes():
        raise BusinessRuleError(
            "FILE_TOO_LARGE", f"The file is larger than {storage.max_upload_bytes() // (1024 * 1024)} MB")


def upload_document(contract_id: UUID, original_name: str, fileobj: BinaryIO,
                    access_role: str, user: CurrentUser) -> dict:
    """The owner uploads a file to a Draft: it becomes the next version and the current one."""
    if user.role != "REQUESTER":
        raise _deny(user, "UPLOAD_DOCUMENT", ForbiddenError(
            "ROLE_NOT_ALLOWED", f"{user.role.title()} users cannot upload contract documents"),
            contract_id)
    contract = contract_repository.find_contract(contract_id)
    if contract is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    if contract["owner_id"] != user.user_id:
        raise _deny(user, "UPLOAD_DOCUMENT", ForbiddenError(
            "NOT_OWNER", "Only the owner can upload documents to this contract"),
            contract_id, contract["status"])
    if contract["status"] != "DRAFT":
        raise _deny(user, "UPLOAD_DOCUMENT", ConflictError(
            "NOT_DRAFT", "Documents can only be uploaded while the contract is a Draft"),
            contract_id, contract["status"])

    file_name = storage.display_name(original_name)
    content = fileobj.read(storage.max_upload_bytes() + 1)  # one byte over the limit is enough to refuse
    _validate_file(file_name, content)

    relative_path = storage.save(contract_id, file_name, content)
    try:
        document = repository.add_document(contract_id, user.user_id, file_name, relative_path, access_role)
    except Exception:
        storage.delete(relative_path)  # no orphan file if the database refused it
        raise
    if document is None:  # submitted by someone between our read and our write
        storage.delete(relative_path)
        raise _deny(user, "UPLOAD_DOCUMENT", ConflictError(
            "NOT_DRAFT", "Documents can only be uploaded while the contract is a Draft"),
            contract_id, contract["status"])
    return document


def list_documents(contract_id: UUID, user: CurrentUser) -> list[dict]:
    if contract_repository.find_contract(contract_id) is None:
        raise NotFoundError("CONTRACT_NOT_FOUND", "Contract not found")
    return repository.list_documents(contract_id, user.role)


def get_download(doc_id: UUID, user: CurrentUser) -> tuple[dict, Path]:
    document = repository.find_document(doc_id)
    if document is None:
        raise NotFoundError("DOCUMENT_NOT_FOUND", "Document not found")
    if not can_see_document(user.role, document["access_role"]):
        raise _deny(user, "DOWNLOAD_DOCUMENT", ForbiddenError(
            "DOCUMENT_NOT_VISIBLE", "Your role cannot open this document"), document["contract_id"])
    try:
        path = storage.resolve(document["file_path"])
    except ValueError:
        path = None
    if path is None or not path.is_file():
        raise NotFoundError("FILE_MISSING", "The stored file could not be found")
    return document, path