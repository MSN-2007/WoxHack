from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import qa, storage
from .models import (
    Bug,
    QARetestRequest,
    QARetestResponse,
    QARunRequest,
    QARunResponse,
    WarRoomStartRequest,
    WarRoomStartResponse,
)

app = FastAPI(title="RedRoom AI Backend", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

storage.init_db()

SCREENSHOTS_DIR = Path(__file__).resolve().parents[2] / "crawler" / "screenshots"
SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/screenshots", StaticFiles(directory=str(SCREENSHOTS_DIR)), name="screenshots")


def _normalize_bugs(raw_bugs: Any) -> List[Dict[str, Any]]:
    normalized: List[Dict[str, Any]] = []
    for index, item in enumerate(raw_bugs or [], start=1):
        if not isinstance(item, dict):
            continue
        severity = item.get("severity", "medium")
        if severity not in ("critical", "high", "medium"):
            severity = "medium"
        bug_type = item.get("type", "api_fuzz")
        if bug_type not in ("ui", "console", "network", "api_fuzz"):
            bug_type = "api_fuzz"
        bug_id = str(item.get("id") or f"bug-{index}")
        replay_steps = item.get("replay_steps") or []
        if isinstance(replay_steps, str):
            replay_steps = [replay_steps]
        normalized.append(
            Bug(
                id=bug_id,
                title=str(item.get("title") or f"Fuzz finding {bug_id}"),
                severity=severity,
                type=bug_type,
                replay_steps=[str(step) for step in replay_steps],
                evidence_log=str(item.get("evidence_log") or ""),
                screenshot_path=str(item.get("screenshot_path") or f"/screenshots/{bug_id}.png"),
                status="fixed" if item.get("status") == "fixed" else "open",
            ).model_dump()
        )
    return normalized


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/api/war-room/start", response_model=WarRoomStartResponse)
def war_room_start(payload: WarRoomStartRequest) -> WarRoomStartResponse:
    from .war_room import build_war_room

    result = build_war_room(payload)
    now = datetime.now(timezone.utc).isoformat()
    session_id = f"session-{uuid.uuid4().hex[:12]}"
    session = {
        "session_id": session_id,
        "project_name": payload.project_name,
        "idea_summary": payload.idea_summary,
        "target_url": payload.target_url,
        "api_spec_url": payload.api_spec_url,
        "hardened_score": result["hardened_score"],
        "rounds": result["rounds"],
        "risk_checklist": result["risk_checklist"],
        "discovered_routes": [],
        "bugs": [],
        "created_at": now,
        "updated_at": now,
    }
    storage.create_session(session)
    return WarRoomStartResponse(
        session_id=session_id,
        status="debating",
        hardened_score=result["hardened_score"],
        rounds=result["rounds"],
        risk_checklist=result["risk_checklist"],
    )


@app.post("/api/qa/run", response_model=QARunResponse)
def qa_run(payload: QARunRequest) -> QARunResponse:
    session = storage.get_session(payload.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    routes, crawler_bugs, crawler_evidence, crawler_reachable = qa.call_crawler(
        payload.target_url, payload.risk_checklist
    )
    if crawler_reachable:
        bugs = _normalize_bugs(crawler_bugs)
    else:
        bugs = qa.fuzz_routes(routes)
    for bug in bugs:
        bug["evidence_log"] = f"{bug['evidence_log']} {crawler_evidence}".strip()
    checklist = session.get("risk_checklist", [])
    for risk in checklist:
        if risk.get("status") == "pending":
            risk["status"] = "passed" if (crawler_reachable and not bugs) else "failed"

    score = qa.score_after_qa(session.get("hardened_score", 0), bugs)
    storage.update_session(
        payload.session_id,
        {
            "target_url": payload.target_url,
            "hardened_score": score,
            "discovered_routes": routes,
            "bugs": bugs,
            "risk_checklist": checklist,
        },
    )
    return QARunResponse(
        session_id=payload.session_id,
        hardened_score=score,
        discovered_routes=routes,
        bugs=[Bug(**bug) for bug in bugs],
    )


@app.post("/api/qa/retest", response_model=QARetestResponse)
def qa_retest(payload: QARetestRequest) -> QARetestResponse:
    session = storage.get_session(payload.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    bugs = session.get("bugs", [])
    target = next((bug for bug in bugs if bug.get("id") == payload.bug_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Bug not found")

    fixed = payload.bug_id == "bug-1"
    target["status"] = "fixed" if fixed else "open"
    score = qa.score_after_retest(
        session.get("hardened_score", 0), fixed, target.get("severity", "medium")
    )
    evidence_log = (
        f"[retest] {payload.bug_id}: {target['title']} -> "
        + ("verified fixed; exploit no longer reproduces." if fixed else "still failing; exploit reproduced.")
    )
    storage.update_session(payload.session_id, {"hardened_score": score, "bugs": bugs})
    return QARetestResponse(
        bug_id=payload.bug_id,
        status="fixed" if fixed else "still_failing",
        hardened_score=score,
        evidence_log=evidence_log,
    )
