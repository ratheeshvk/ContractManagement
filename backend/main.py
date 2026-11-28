import os

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

import service
from models import HealthStatus

app = FastAPI(title="Contract Management")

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
