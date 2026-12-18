
import json

from fastapi import APIRouter, Depends
import aiosqlite

from .database import get_db
from .auth import require_role
from .queue_engine import prioritize_scans, calculate_queue_comparison

router = APIRouter(prefix="/api/queue", tags=["Queue"])


@router.get("/")
async def get_queue(
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RADIOLOGIST"))
):
    cursor = await db.execute("""
        SELECT scans.*,
               patients.name AS patient_name,
               patients.age AS patient_age,
               patients.gender AS patient_gender
        FROM scans
        JOIN patients ON scans.patient_id = patients.id
        WHERE scans.status NOT IN (
            'CONFIRM', 'OVERRIDE', 'DOWNGRADE',
            'FALSE_POSITIVE', 'MARK_REVIEWED'
        )
        ORDER BY scans.created_at ASC
    """)

    fifo_queue = [dict(row) for row in await cursor.fetchall()]
    ai_queue = prioritize_scans([scan.copy() for scan in fifo_queue])

    fifo_positions = {
        scan["id"]: index + 1
        for index, scan in enumerate(fifo_queue)
    }

    result = []

    for index, scan in enumerate(ai_queue):
        fifo_rank = fifo_positions[scan["id"]]
        ai_rank = index + 1

        try:
            findings = (
                json.loads(scan["all_findings_json"])
                if scan["all_findings_json"] else []
            )
        except (json.JSONDecodeError, TypeError):
            findings = []

        result.append({
            **scan,
            "all_findings": findings,
            **calculate_queue_comparison(fifo_rank, ai_rank)
        })

    return {
        "fifo_queue": fifo_queue,
        "ai_prioritized_queue": result,
        "total_waiting": len(fifo_queue)
    }
