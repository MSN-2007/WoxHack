from datetime import datetime, timezone

import aiosqlite


async def log_action(
    db: aiosqlite.Connection,
    scan_id: int,
    action: str,
    performed_by: str,
    notes: str | None = None
):
    await db.execute(
        """
        INSERT INTO audit_logs (
            scan_id,
            action,
            performed_by,
            notes,
            created_at
        )
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            scan_id,
            action,
            performed_by,
            notes,
            datetime.now(timezone.utc).isoformat()
        )
    )

    await db.commit()


async def get_scan_audit(
    db: aiosqlite.Connection,
    scan_id: int
):
    cursor = await db.execute(
        """
        SELECT *
        FROM audit_logs
        WHERE scan_id = ?
        ORDER BY created_at ASC
        """,
        (scan_id,)
    )

    return await cursor.fetchall()