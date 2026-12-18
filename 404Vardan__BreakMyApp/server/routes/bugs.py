"""Bugs: list, detail with re-test history, start a re-test."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

router = APIRouter(prefix="/api/bugs", tags=["bugs"])
FINISHED = {"completed", "cancelled", "failed"}


def card(bug: dict) -> dict:
    """The record as the Reporter wrote it, plus the database id and the latest re-test result."""
    record = dict(bug["record"] or {})
    record.update(uid=bug["id"], bug_no=bug["bug_no"], mission_id=bug["mission_id"],
                  retest_status=bug["retest_status"])
    return record


@router.get("")
def list_bugs(request: Request, mission_id: str | None = None, status: str | None = None) -> list[dict]:
    return [card(b) for b in request.app.state.db.bugs(mission_id, status)]


@router.get("/{uid}")
def read(uid: str, request: Request) -> dict:
    bug = request.app.state.db.bug(uid)
    if bug is None:
        raise HTTPException(404, "No such bug")
    return card(bug) | {"retests": request.app.state.db.retests(uid)}


@router.post("/{uid}/retest", status_code=202)
def retest(uid: str, request: Request) -> dict:
    bug = request.app.state.db.bug(uid)
    if bug is None:
        raise HTTPException(404, "No such bug")
    mission = request.app.state.db.mission(bug["mission_id"])
    if mission["status"] not in FINISHED or request.app.state.runs.busy.get(bug["mission_id"]):
        raise HTTPException(409, "Wait until the mission or the current re-test has finished")
    request.app.state.runs.start_retest(bug["mission_id"], [bug["bug_no"]])
    return {"ok": True, "mission_id": bug["mission_id"]}
