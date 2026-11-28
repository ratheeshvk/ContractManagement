import os

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

import service
from contracts.router import router as contracts_router
from errors import install_error_handlers
from models import HealthStatus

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
app.include_router(contracts_router)
