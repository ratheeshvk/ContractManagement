import os

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

import service
from audit_trail.router import router as audit_router
from auth.router import router as auth_router
from contracts.router import router as contracts_router
from dashboard.router import router as dashboard_router
from deps import get_current_user
from documents.router import router as documents_router
from errors import install_error_handlers
from models import HealthStatus
from notifications.router import router as notifications_router
from tracker.router import router as tracker_router
from workflow.router import router as workflow_router

app = FastAPI(title="Contract Management")
install_error_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter()


@api.get("/health", response_model=HealthStatus)
def health():
    return service.health()


app.include_router(api)
app.include_router(auth_router)

# Every feature router goes here so no /api route can be reached without a valid token.
for protected in (
    contracts_router,
    dashboard_router,
    notifications_router,
    tracker_router,
    audit_router,
    documents_router,
    workflow_router,
):
    app.include_router(protected, dependencies=[Depends(get_current_user)])
