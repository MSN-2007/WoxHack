"""Missions: start, list, read, cancel, live events, map, latest frame, re-test all."""
from __future__ import annotations

import json

import asyncio
from collections.abc import AsyncIterable
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel, Field

from agent.attacks import MISSIONS, PERSONALITIES

router = APIRouter(prefix="/api/missions", tags=["missions"])
FINISHED = {"completed", "cancelled", "failed"}


class Budget(BaseModel):
    max_pages: int | None = Field(None, ge=1, le=200)
    max_actions: int | None = Field(None, ge=10, le=5000)
    max_seconds: int | None = Field(None, ge=10, le=1800)


class LoginIn(BaseModel):
    """A test account for pages behind a login. Used once to sign in; never saved or logged."""
    url: str = "login"
    username: str = Field("", max_length=200)
    password: str = Field("", max_length=200, repr=False)


class MissionIn(BaseModel):
    target_url: str = Field(..., pattern=r"^https?://")
    mission_type: str = "full"
    personas: list[str] | None = None
    budget: Budget = Budget()
    owner_confirmed: bool = False
    project_id: str | None = None
    labs: list[str] = []
    login: LoginIn | None = None


def _get(request: Request, mission_id: str) -> dict:
    mission = request.app.state.db.mission(mission_id)
    if mission is None:
        raise HTTPException(404, "No such mission")
    return mission


@router.post("", status_code=202)
def start(body: MissionIn, request: Request) -> dict:
    if body.mission_type not in MISSIONS:
        raise HTTPException(422, f"mission_type must be one of {', '.join(MISSIONS)}")
    allowed = [*PERSONALITIES, "promise"]
    if body.personas and not set(body.personas) <= set(allowed):
        raise HTTPException(422, f"personas must be from {', '.join(allowed)}")
    if not body.owner_confirmed:
        raise HTTPException(422, "Confirm that you own this app or have permission to test it")
    mission_id = request.app.state.runs.start_mission(body.target_url, body.mission_type, body.personas,
                                                      body.budget.model_dump(), body.owner_confirmed,
                                                      project_id=body.project_id, labs=body.labs,
                                                      login=body.login.model_dump() if body.login and body.login.username else None)
    return {"id": mission_id, "status": "queued"}


@router.get("")
def list_missions(request: Request) -> list[dict]:
    return request.app.state.db.all(
        "SELECT id, target_url, mission_type, status, started_at, finished_at, health, counts, stats, untested, is_demo "
        "FROM missions ORDER BY started_at DESC")


@router.get("/types")
def mission_types() -> dict:
    return {k: {"label": v["label"], "personas": v["personas"]} for k, v in MISSIONS.items()}


@router.get("/{mission_id}")
def read(mission_id: str, request: Request) -> dict:
    mission = _get(request, mission_id)
    mission["busy"] = request.app.state.runs.busy.get(mission_id)
    return mission


@router.post("/{mission_id}/cancel")
def cancel(mission_id: str, request: Request) -> dict:
    _get(request, mission_id)
    if not request.app.state.runs.cancel(mission_id):
        raise HTTPException(409, "This mission isn't running")
    return {"ok": True}


@router.get("/{mission_id}/map")
def app_map(mission_id: str, request: Request) -> dict:
    _get(request, mission_id)
    return request.app.state.db.map(mission_id)


@router.get("/{mission_id}/promises")
def promises(mission_id: str, request: Request) -> dict:
    """Promises found on the app's pages and whether the app kept them (Promise Checker)."""
    _get(request, mission_id)
    path = request.app.state.runs.mission_dir(mission_id) / "report.json"
    if not path.exists():
        return {"available": False, "promises": []}
    report = json.loads(path.read_text(encoding="utf-8"))
    return {"available": "promises" in report, "promises": report.get("promises", [])}


@router.get("/{mission_id}/labs")
def labs(mission_id: str, request: Request) -> dict:
    """Results of the extra checks (phones, slow internet, accessibility, speed, security basics)."""
    _get(request, mission_id)
    path = request.app.state.runs.mission_dir(mission_id) / "report.json"
    report = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {"labs": report.get("labs", [])}


@router.get("/{mission_id}/frames/latest")
def latest_frame(mission_id: str, request: Request):
    _get(request, mission_id)
    frame = request.app.state.runs.frames.get(mission_id)
    if frame is None:
        frames = sorted((request.app.state.runs.mission_dir(mission_id) / "frames").glob("*.jpg"))
        if not frames:
            raise HTTPException(404, "No frames yet")
        path = frames[-1]
    else:
        path = frame[1]
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.post("/{mission_id}/retest-all", status_code=202)
def retest_all(mission_id: str, request: Request) -> dict:
    mission = _get(request, mission_id)
    if mission["status"] not in FINISHED or request.app.state.runs.busy.get(mission_id):
        raise HTTPException(409, "Wait until the mission has finished")
    request.app.state.runs.start_retest(mission_id, None)
    return {"ok": True}


@router.get("/{mission_id}/events", response_class=EventSourceResponse)
async def events(mission_id: str, request: Request,
                 last_event_id: Annotated[int | None, Header()] = None,
                 after: int | None = None) -> AsyncIterable[ServerSentEvent]:
    """Live events. Reconnecting clients send Last-Event-ID (or ?after=) and get what they missed."""
    _get(request, mission_id)
    db, runs = request.app.state.db, request.app.state.runs
    cursor = last_event_id if last_event_id is not None else (after or 0)
    last_frame, idle = 0, 0
    yield ServerSentEvent(comment="BreakMyApp live events", retry=2000)
    while True:
        if await request.is_disconnected():
            break
        rows = db.events_after(mission_id, cursor)
        for row in rows:
            cursor = row["id"]
            yield ServerSentEvent(data={"type": row["type"], "seq": row["seq"], "payload": row["payload"],
                                        "at": row["created_at"]}, event=row["type"], id=str(row["id"]))
        frame = runs.frames.get(mission_id)
        if frame and frame[0] != last_frame:
            last_frame = frame[0]
            yield ServerSentEvent(data={"type": "frame", "payload": {"seq": last_frame}}, event="frame")
        if rows:
            idle = 0
            continue
        mission = db.mission(mission_id)
        busy = runs.busy.get(mission_id) or mission_id in runs.active
        idle += 1
        if idle % 30 == 0:
            yield ServerSentEvent(comment="ping")
        if mission["status"] in FINISHED and not busy and idle > 4:
            # finished and quiet: keep the connection open for re-tests, but slowly
            await asyncio.sleep(1.0)
        else:
            await asyncio.sleep(0.25)
