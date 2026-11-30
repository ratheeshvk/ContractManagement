"""router.py: thin endpoints for US-02. Receive the request, delegate to the service.
Role, owner, status and visibility checks live in the service so that refusals are audited.
main.py requires a valid token for every route here."""
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse

from deps import CurrentUser, get_current_user

from . import service
from .models import AccessRole, DocumentResponse

router = APIRouter(prefix="/api", tags=["US-02 contract documents"])


@router.post("/contracts/{contract_id}/documents", response_model=DocumentResponse, status_code=201)
def upload_document(contract_id: UUID, file: UploadFile = File(...),
                    access_role: AccessRole = Form("ALL"),
                    user: CurrentUser = Depends(get_current_user)):
    return service.upload_document(contract_id, file.filename, file.file, access_role, user)


@router.get("/contracts/{contract_id}/documents", response_model=list[DocumentResponse])
def list_documents(contract_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return service.list_documents(contract_id, user)


@router.get("/documents/{doc_id}/download")
def download_document(doc_id: UUID, user: CurrentUser = Depends(get_current_user)):
    document, path = service.get_download(doc_id, user)
    return FileResponse(path, filename=document["file_name"])