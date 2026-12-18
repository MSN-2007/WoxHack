
import json
from pathlib import Path
from uuid import uuid4

import aiosqlite
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from .database import get_db
from .auth import get_current_user, require_role
from .ml_bridge import screen_xray
from .websocket_manager import manager

router = APIRouter(prefix="/api/scans", tags=["Scans"])

BASE_DIR = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "uploads"
HEATMAP_DIR = BASE_DIR / "heatmaps"

ALLOWED_TYPES = {"image/jpeg", "image/png"}
MAX_FILE_SIZE = 10 * 1024 * 1024


@router.post("/upload")
async def upload_scan(
    patient_id: int,
    file: UploadFile = File(...),
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RECEPTIONIST"))
):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Only JPEG and PNG images are allowed")

    cursor = await db.execute(
        "SELECT id FROM patients WHERE id = ?", (patient_id,)
    )
    if await cursor.fetchone() is None:
        raise HTTPException(404, "Patient not found")

    content = await file.read(MAX_FILE_SIZE + 1)

    if not content:
        raise HTTPException(400, "Uploaded file is empty")

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "File exceeds the 10 MB limit")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    HEATMAP_DIR.mkdir(parents=True, exist_ok=True)

    extension = ".jpg" if file.content_type == "image/jpeg" else ".png"
    filename = f"{uuid4().hex}{extension}"

    image_path = UPLOAD_DIR / filename
    heatmap_path = HEATMAP_DIR / f"{Path(filename).stem}_heatmap.png"

    image_path.write_bytes(content)
    scan_id = None

    try:
        cursor = await db.execute(
            """
            INSERT INTO scans (patient_id, image_path, status)
            VALUES (?, ?, 'PROCESSING')
            """,
            (patient_id, str(image_path))
        )
        await db.commit()
        scan_id = cursor.lastrowid

        ai_result = await screen_xray(
            str(image_path),
            str(heatmap_path)
        )

        findings = ai_result.get("all_findings", [])

        await db.execute(
            """
            UPDATE scans
            SET prediction = ?,
                confidence = ?,
                urgency_score = ?,
                priority_tier = ?,
                ai_summary = ?,
                heatmap_path = ?,
                all_findings_json = ?,
                status = 'WAITING'
            WHERE id = ?
            """,
            (
                ai_result["top_finding"],
                ai_result["confidence"],
                ai_result["urgency_score"],
                ai_result["priority_tier"],
                ai_result["ai_summary"],
                str(heatmap_path),
                json.dumps(findings),
                scan_id
            )
        )
        await db.commit()

        if ai_result["priority_tier"] == "CRITICAL":
            await manager.broadcast({
                "event": "critical_alert",
                "scan_id": scan_id,
                "patient_id": patient_id,
                "top_finding": ai_result["top_finding"],
                "urgency_score": ai_result["urgency_score"],
                "priority_tier": ai_result["priority_tier"]
            })

        await manager.broadcast({
            "event": "scan_processed",
            "scan_id": scan_id,
            "priority_tier": ai_result["priority_tier"],
            "urgency_score": ai_result["urgency_score"]
        })

        return {
            "message": "Scan uploaded and screened successfully",
            "scan_id": scan_id,
            "status": "WAITING",
            **ai_result
        }

    except Exception:
        if scan_id is not None:
            await db.execute(
                "UPDATE scans SET status = 'PROCESSING_FAILED' WHERE id = ?",
                (scan_id,)
            )
            await db.commit()
        else:
            image_path.unlink(missing_ok=True)
        raise


@router.get("/{scan_id}")
async def get_scan_details(
    scan_id: int,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    cursor = await db.execute(
        """
        SELECT scans.*,
               patients.name AS patient_name,
               patients.age AS patient_age,
               patients.gender AS patient_gender,
               patients.contact AS patient_contact
        FROM scans
        JOIN patients ON scans.patient_id = patients.id
        WHERE scans.id = ?
        """,
        (scan_id,)
    )

    scan = await cursor.fetchone()

    if scan is None:
        raise HTTPException(404, "Scan not found")

    result = dict(scan)

    try:
        result["all_findings"] = (
            json.loads(result["all_findings_json"])
            if result["all_findings_json"] else []
        )
    except (json.JSONDecodeError, TypeError):
        result["all_findings"] = []

    return result


@router.get("/{scan_id}/image")
async def get_original_image(
    scan_id: int,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    cursor = await db.execute(
        "SELECT image_path FROM scans WHERE id = ?",
        (scan_id,)
    )
    scan = await cursor.fetchone()

    if scan is None:
        raise HTTPException(404, "Scan not found")

    path = Path(scan["image_path"]).resolve()

    if not path.is_relative_to(UPLOAD_DIR.resolve()) or not path.is_file():
        raise HTTPException(404, "Image not found")

    return FileResponse(path)


@router.get("/{scan_id}/heatmap")
async def get_heatmap(
    scan_id: int,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RADIOLOGIST"))
):
    cursor = await db.execute(
        "SELECT heatmap_path FROM scans WHERE id = ?",
        (scan_id,)
    )
    scan = await cursor.fetchone()

    if scan is None:
        raise HTTPException(404, "Scan not found")

    if not scan["heatmap_path"]:
        raise HTTPException(404, "Heatmap not available")

    path = Path(scan["heatmap_path"]).resolve()

    if not path.is_relative_to(HEATMAP_DIR.resolve()) or not path.is_file():
        raise HTTPException(404, "Heatmap not found")

    return FileResponse(path)
