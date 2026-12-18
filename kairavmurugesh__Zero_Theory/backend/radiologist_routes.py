
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import aiosqlite

from .database import get_db
from .auth import require_role
from .audit import log_action

router = APIRouter(
    prefix="/api/radiologist",
    tags=["Radiologist"]
)


class ReviewAction(BaseModel):
    action: str
    notes: str | None = Field(default=None, max_length=2000)


ALLOWED_ACTIONS = {
    "CONFIRM",
    "OVERRIDE",
    "DOWNGRADE",
    "FALSE_POSITIVE",
    "MARK_REVIEWED"
}


@router.post("/scans/{scan_id}/action")
async def review_scan(
    scan_id: int,
    review: ReviewAction,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RADIOLOGIST"))
):
    if review.action not in ALLOWED_ACTIONS:
        raise HTTPException(400, "Invalid review action")

    cursor = await db.execute(
        "SELECT id FROM scans WHERE id = ?", (scan_id,)
    )
    if await cursor.fetchone() is None:
        raise HTTPException(404, "Scan not found")

    await db.execute(
        """
        UPDATE scans
        SET status = ?, reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        (review.action, scan_id)
    )

    await log_action(
        db,
        scan_id,
        review.action,
        current_user["user_id"],
        review.notes
    )

    return {
        "message": "Radiologist action recorded",
        "scan_id": scan_id,
        "action": review.action
    }
