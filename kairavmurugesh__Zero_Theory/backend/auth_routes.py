
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import aiosqlite

from .database import get_db
from .auth import verify_password, create_access_token

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    username: str
    password: str


@router.post("/login")
async def login(
    credentials: LoginRequest,
    db: aiosqlite.Connection = Depends(get_db)
):
    cursor = await db.execute(
        """
        SELECT id, username, password_hash, role
        FROM users
        WHERE username = ?
        """,
        (credentials.username,)
    )

    user = await cursor.fetchone()

    if user is None or not verify_password(
        credentials.password,
        user["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    token = create_access_token(
        user_id=str(user["id"]),
        role=user["role"]
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "role": user["role"]
        }
    }
