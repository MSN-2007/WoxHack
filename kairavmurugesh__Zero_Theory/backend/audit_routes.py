
from fastapi import APIRouter, Depends
import aiosqlite

from .database import get_db
from .auth import require_role

router = APIRouter(prefix="/api/audit", tags=["Audit"])


@router.get("/")
async def get_all_audit_logs(
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RADIOLOGIST"))
):
    cursor = await db.execute("""
        SELECT audit_logs.*,
               scans.patient_id,
               scans.prediction,
               patients.name AS patient_name
        FROM audit_logs
        JOIN scans ON audit_logs.scan_id = scans.id
        JOIN patients ON scans.patient_id = patients.id
        ORDER BY audit_logs.created_at DESC
    """)

    return [dict(log) for log in await cursor.fetchall()]
