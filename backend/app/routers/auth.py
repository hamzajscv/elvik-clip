"""Authentication endpoints."""
from __future__ import annotations

import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User, now, uid
from ..schemas import AuthResponse, LoginIn, RegisterIn, UserOut
from ..security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_rate_limit,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterIn,
    db: Session = Depends(get_db),
    _: None = Depends(require_rate_limit("register", limit=8)),
):
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(
        id=uid(), email=payload.email, name=payload.name.strip() or payload.email.split("@")[0],
        password_hash=hash_password(payload.password), is_active=True, created_at=now(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginIn,
    db: Session = Depends(get_db),
    _: None = Depends(require_rate_limit("login", limit=12)),
):
    user = db.scalar(select(User).where(User.email == payload.email))
    # Always run a hash comparison to avoid trivial user enumeration by timing.
    dummy = "pbkdf2_sha256$260000$" + secrets.token_hex(16) + "$" + secrets.token_hex(32)
    valid = verify_password(payload.password, user.password_hash if user else dummy)
    if not user or not valid or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)


@router.post("/logout")
def logout(_: User = Depends(get_current_user)):
    """JWTs are stateless: clients must discard the token. No server-side session exists."""
    return {"ok": True}
