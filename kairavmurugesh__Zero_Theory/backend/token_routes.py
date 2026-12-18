
from fastapi import APIRouter, Depends, HTTPException
import aiosqlite

from .database import get_db
from .auth import require_role

router = APIRouter(prefix="/api/tokens", tags=["Tokens"])


@router.post("/assign/{scan_id}")
async def assign_token(
    scan_id: int,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RECEPTIONIST"))
):
    cursor = await db.execute(
        "SELECT id, token_number, status FROM scans WHERE id = ?",
        (scan_id,)
    )
    scan = await cursor.fetchone()

    if scan is None:
        raise HTTPException(404, "Scan not found")

    if scan["token_number"] is not None:
        return {
            "message": "Token already assigned",
            "token_number": scan["token_number"]
        }

    cursor = await db.execute(
        "SELECT COALESCE(MAX(token_number), 0) + 1 AS next_token FROM scans"
    )
    result = await cursor.fetchone()
    token_number = result["next_token"]

    await db.execute(
        "UPDATE scans SET token_number = ? WHERE id = ?",
        (token_number, scan_id)
    )
    await db.commit()

    return {
        "message": "Token assigned successfully",
        "scan_id": scan_id,
        "token_number": token_number
    }
