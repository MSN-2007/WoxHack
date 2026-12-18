"""PrepPulse FastAPI REST API server."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from config import get_settings
from db import get_db
from demo_data import DEMO_USERS
from services.adaptive import evaluate_turn_and_adapt
from services.ats import analyze_resume_and_jd, extract_resume_text
from services.grader import grade_session

settings = get_settings()
app = FastAPI(title="PrepPulse API", version="1.0.0")

origins = [
    settings.frontend_origin,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LiveKitTokenRequest(BaseModel):
    session_id: str
    user_id: str = "priya"
    participant_name: str | None = None


class InterviewTurnRequest(BaseModel):
    session_id: str
    candidate_answer: str
    forced_mode: str | None = None


class ReportRequest(BaseModel):
    session_id: str


class TogglePrepTaskRequest(BaseModel):
    is_completed: bool


@app.get("/health")
def health_check() -> dict[str, Any]:
    db = get_db()
    return {
        "status": "ok",
        "supabase_live": db.is_supabase_live,
        "livekit_configured": settings.has_livekit,
        "gemini_configured": settings.has_gemini,
    }


@app.get("/api/presets")
def get_demo_presets() -> dict[str, Any]:
    return {
        "presets": [
            {
                "id": u["slug"],
                "name": u["full_name"],
                "initials": u["initials"],
                "role_tag": u["role_tag"],
                "resume_file": u["resume_file"],
                "resume_text": u["resume_text"],
                "jd_text": u["jd_text"],
            }
            for u in DEMO_USERS.values()
        ]
    }


@app.post("/api/analyze")
async def analyze_endpoint(
    request: Request,
    user_id: str = Form("priya"),
    resume_text: str = Form(""),
    jd_text: str = Form(""),
    round_type: str = Form("Technical"),
    scope: str = Form("combined"),
    resume_file: UploadFile | None = File(None),
) -> dict[str, Any]:
    content_type = request.headers.get("content-type", "")
    file_bytes: bytes | None = None
    filename: str | None = None

    if "application/json" in content_type:
        body = await request.json()
        user_id = str(body.get("user_id", "priya"))
        resume_text = str(body.get("resume_text", ""))
        jd_text = str(body.get("jd_text", ""))
        round_type = str(body.get("round_type", "Technical"))
        scope = str(body.get("scope", "combined"))
    elif resume_file is not None:
        file_bytes = await resume_file.read()
        filename = resume_file.filename

    if round_type not in ("Technical", "Behavioral", "Mixed"):
        round_type = "Technical"
    if scope not in ("combined", "single"):
        scope = "combined"

    extracted_text = extract_resume_text(file_bytes, filename, resume_text)
    if not extracted_text:
        raise HTTPException(status_code=400, detail="Resume text or PDF is required.")
    if not jd_text.strip():
        raise HTTPException(status_code=400, detail="Target Job Description is required.")

    db = get_db()
    resolved_uid, demo = db.resolve_and_seed_user(user_id)
    memory = db.get_candidate_memory(resolved_uid)

    plan = analyze_resume_and_jd(
        resume_text=extracted_text,
        jd_text=jd_text,
        round_type=round_type,
        scope=scope,
        memory=memory,
    )

    resolved_filename = filename or (demo["resume_file"] if demo else "Pasted_Resume.txt")
    resume_id = db.save_resume(
        user_id=resolved_uid,
        file_name=resolved_filename,
        raw_text=extracted_text,
        extracted_projects=plan.get("extracted_projects", []),
        extracted_skills=plan.get("matched_keywords", []),
        pdf_bytes=file_bytes if (filename and filename.lower().endswith(".pdf")) else None,
    )

    session = db.create_session(
        {
            "user_id": resolved_uid,
            "resume_id": resume_id,
            "target_role": plan["target_role"],
            "jd_text": jd_text,
            "round_type": round_type,
            "scope": scope,
            "ats_score": plan["ats_score"],
            "matched_keywords": plan["matched_keywords"],
            "missing_keywords": plan["missing_keywords"],
            "topic_queue": plan["topic_queue"],
            "status": "planned",
            "peak_difficulty": 2,
        }
    )

    memory_flags = [m for m in memory if m.get("is_recurring_gap")]
    return {
        "session_id": session["id"],
        "user_id": resolved_uid,
        "resume_id": resume_id,
        "resume_text": extracted_text,
        "target_role": plan["target_role"],
        "ats_score": plan["ats_score"],
        "matched_keywords": plan["matched_keywords"],
        "missing_keywords": plan["missing_keywords"],
        "extracted_projects": plan["extracted_projects"],
        "topic_queue": plan["topic_queue"],
        "memory_flags": memory_flags,
        "llm_provider": plan.get("llm_provider", "heuristic_fallback"),
    }


@app.post("/api/livekit-token")
def create_livekit_token(req: LiveKitTokenRequest) -> dict[str, Any]:
    db = get_db()
    session = db.get_session(req.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found.")

    db.update_session(req.session_id, {"status": "in_progress"})
    room_name = f"preppulse-{req.session_id[:12]}"
    metadata_str = json_dumps_compact({"session_id": req.session_id, "user_id": session["user_id"]})

    if not settings.has_livekit:
        return {
            "token": None,
            "server_url": settings.livekit_url or "",
            "room_name": room_name,
            "demo_mode": True,
            "message": "LiveKit credentials not configured; running interactive fallback voice/text room.",
        }

    from livekit import api

    token = (
        api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(req.user_id)
        .with_name(req.participant_name or "Candidate")
        .with_metadata(metadata_str)
        .with_grants(
            api.VideoGrants(
                room_join=True,
                room=room_name,
                can_publish=True,
                can_subscribe=True,
                can_publish_data=True,
            )
        )
        .with_room_config(
            api.RoomConfiguration(
                agents=[
                    api.RoomAgentDispatch(
                        agent_name="Morgan-22b8",
                        metadata=metadata_str,
                    )
                ]
            )
        )
        .to_jwt()
    )

    return {
        "token": token,
        "server_url": settings.livekit_url,
        "room_name": room_name,
        "demo_mode": False,
    }


def json_dumps_compact(obj: dict[str, Any]) -> str:
    import json

    return json.dumps(obj, separators=(",", ":"))


@app.post("/api/interview/turn")
def submit_interview_turn(req: InterviewTurnRequest) -> dict[str, Any]:
    db = get_db()
    session = db.get_session(req.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found.")

    result = evaluate_turn_and_adapt(
        session=session,
        candidate_answer=req.candidate_answer,
        forced_mode=req.forced_mode,
    )
    if result.get("turn_record"):
        db.add_turn(result["turn_record"])
        db.update_session(req.session_id, {"status": "in_progress"})

    return {
        "ai_response": result["ai_response"],
        "agent_state": result["agent_state"],
        "completed": result["completed"],
    }


@app.get("/api/sessions/{session_id}")
def get_session_detail(session_id: str) -> dict[str, Any]:
    db = get_db()
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    return session


@app.post("/api/report")
def generate_report(req: ReportRequest) -> dict[str, Any]:
    db = get_db()
    session = db.get_session(req.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found.")

    report = grade_session(session)
    completed_at = datetime.now(timezone.utc).isoformat()

    db.update_session(
        req.session_id,
        {
            "status": "completed",
            "overall_score": report["overall_score"],
            "verdict": report["verdict"],
            "rubric_scores": report["rubric_scores"],
            "critiques": report["critiques"],
            "completed_at": completed_at,
        },
    )

    db.upsert_candidate_memory(session["user_id"], report.get("memory_updates", []))
    saved_tasks = db.insert_prep_tasks(
        session["user_id"], req.session_id, report.get("prep_tasks", [])
    )

    updated = db.get_session(req.session_id) or session
    return {
        "session_id": req.session_id,
        "user_id": session["user_id"],
        "target_role": updated.get("target_role"),
        "ats_score": updated.get("ats_score", 0),
        "peak_difficulty": updated.get("peak_difficulty", 2),
        "overall_score": report["overall_score"],
        "verdict": report["verdict"],
        "rubric_scores": report["rubric_scores"],
        "critiques": report["critiques"],
        "prep_tasks": saved_tasks,
        "grader_provider": report.get("grader_provider", "heuristic_fallback"),
    }


@app.get("/api/dashboard/{user_id}")
def get_dashboard(user_id: str) -> dict[str, Any]:
    db = get_db()
    return db.get_dashboard(user_id)


@app.patch("/api/prep-tasks/{task_id}")
def patch_prep_task(task_id: str, req: TogglePrepTaskRequest) -> dict[str, Any]:
    db = get_db()
    updated = db.toggle_prep_task(task_id, req.is_completed)
    if not updated:
        raise HTTPException(status_code=404, detail="Prep task not found.")
    return updated
