"""Prompt Forensics and Vaccinate Your AI.

The project folder and its AI coding tool history stay on this laptop. Only the birth prompt and the
patched prompt are ever shown; the history itself is never stored in the database.
"""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from agent.forensics import vaccine
from agent.forensics.history import history_dir
from agent.forensics.trace import birth_prompt, risk_scan

router = APIRouter(prefix="/api", tags=["forensics"])
LOCAL_ONLY = ("Prompt Forensics reads your AI coding tool's history from your own laptop, so it only works "
              "when BreakMyApp runs there. Nothing is uploaded.")


class ConnectIn(BaseModel):
    path: str


def _local() -> None:
    if os.getenv("BMA_HOSTED") == "1":
        raise HTTPException(409, LOCAL_ONLY)


@router.post("/projects/connect")
def connect(body: ConnectIn, request: Request) -> dict:
    _local()
    folder = Path(body.path.strip().strip('"')).expanduser()
    if not folder.is_dir():
        raise HTTPException(422, "That folder doesn't exist on this laptop")
    folder = folder.resolve()
    risk = risk_scan(folder)
    risk["has_history"] = history_dir(folder).is_dir()
    risk["has_git"] = (folder / ".git").exists()
    pid = request.app.state.db.save_project(str(folder), risk)
    return {"id": pid, "path": str(folder), **_summary(risk)}


def _summary(risk: dict) -> dict:
    return {"prompts": risk["prompts"], "with_edits": risk["with_edits"], "risky": len(risk["risky"]),
            "has_history": risk.get("has_history"), "has_git": risk.get("has_git")}


@router.get("/projects/{project_id}/prompt-risk")
def prompt_risk(project_id: str, request: Request) -> dict:
    project = request.app.state.db.project(project_id)
    if project is None:
        raise HTTPException(404, "No such project")
    return {"id": project_id, "path": project["path"], **project["risk"]}


def _bug_and_project(uid: str, request: Request) -> tuple[dict, Path, dict]:
    _local()
    db = request.app.state.db
    bug = db.bug(uid)
    if bug is None:
        raise HTTPException(404, "No such bug")
    mission = db.mission(bug["mission_id"])
    project = db.project(mission.get("project_id")) if mission.get("project_id") else None
    if project is None:
        raise HTTPException(409, "Connect the app's project folder when you start a test to see which prompt wrote this code")
    record = dict(bug["record"] or {}) | {"bug_no": bug["bug_no"]}
    return record, Path(project["path"]), mission


@lru_cache(maxsize=256)
def _trace(path: str, uid: str, rule: str, location: str, endpoint: str | None, bug_no: str, before: str,
           network: tuple) -> dict:
    return birth_prompt(Path(path), {"rule": rule, "location": location, "endpoint": endpoint, "bug_no": bug_no,
                                     "network": [dict(method=m, path=p) for m, p in network]}, before=before)


@router.get("/bugs/{uid}/birth-prompt")
def read_birth_prompt(uid: str, request: Request) -> dict:
    bug, folder, mission = _bug_and_project(uid, request)
    network = tuple((c["method"], c["path"]) for c in (bug.get("evidence") or {}).get("network", []))
    return _trace(str(folder), uid, bug["rule"], bug["location"], bug.get("endpoint"), bug["bug_no"],
                  mission["started_at"].replace("+00:00", "Z"), network)


@router.get("/bugs/{uid}/vaccine")
def read_vaccine(uid: str, request: Request) -> dict:
    bug, folder, _ = _bug_and_project(uid, request)
    return vaccine.proposal(folder, bug)


@router.post("/bugs/{uid}/vaccine/apply")
def apply_vaccine(uid: str, request: Request) -> dict:
    bug, folder, _ = _bug_and_project(uid, request)
    try:
        return vaccine.apply(folder, bug)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


# ------------------------------------------------------------------ Bug Reels

@router.get("/bugs/{uid}/reel")
def reel(uid: str, request: Request, format: str = "16x9"):
    """A short captioned video of the bug, made from the real frames of its verified replay."""
    from fastapi.responses import FileResponse

    from agent.reels.make_reel import SIZES, make_reel

    if format not in SIZES:
        raise HTTPException(422, "format must be 16x9 or 9x16")
    db = request.app.state.db
    bug = db.bug(uid)
    if bug is None:
        raise HTTPException(404, "No such bug")
    record = dict(bug["record"] or {}) | {"bug_no": bug["bug_no"]}
    evidence = record.get("evidence") or {}
    anchor = evidence.get("trace") or evidence.get("screenshot")
    root = request.app.state.runs.artifact_dir
    bug_dir = (root / anchor).parent if anchor else request.app.state.runs.mission_dir(bug["mission_id"]) / "bugs" / record["id"]
    out = bug_dir / f"reel_{format}.mp4"
    if not out.exists():
        try:
            make_reel(record, bug_dir, out, format)
        except Exception as exc:  # ffmpeg missing or a broken trace: say so plainly
            raise HTTPException(503, f"Couldn't make the reel: {exc}") from exc
    return FileResponse(out, media_type="video/mp4", filename=f"{bug['bug_no']}-{format}.mp4")
