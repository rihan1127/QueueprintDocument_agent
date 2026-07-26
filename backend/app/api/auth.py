from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from typing import Dict

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends()) -> Dict[str, str]:
    # Simplified login for dev purposes
    # Accepts any login for test-shop
    return {
        "access_token": "test-token-value",
        "refresh_token": "test-refresh-token-value",
        "token_type": "bearer"
    }
