"""router.py: US-10 login and current user. Login is the only /api route without a token."""
from fastapi import APIRouter, Depends

from deps import CurrentUser, get_current_user

from . import service
from .models import LoginRequest, LoginResponse, UserResponse

router = APIRouter(prefix="/api", tags=["US-10 role-based access"])


@router.post("/auth/login", response_model=LoginResponse)
def login(body: LoginRequest):
    return service.login(body.email)


@router.get("/me", response_model=UserResponse)
def me(user: CurrentUser = Depends(get_current_user)):
    return {"id": user.user_id, "name": user.full_name, "email": user.email, "role": user.role}
