"""Demo controls (DemoKart only) and the scoreboard.

These are clearly demo controls: they flip DemoKart's fix switches so the re-test loop can
be shown on stage. With a real app, the user fixes their own code. The planted-bug list
is read here only to map a bug card to its switch; the agent never reads it.
"""
from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from tools import score

from ..runs import demo_call, is_demo_shop

router = APIRouter(prefix="/api", tags=["demo"])
DEFAULT_DEMO = "http://127.0.0.1:8000"


class ResetIn(BaseModel):
    target_url: str | None = None


@router.post("/bugs/{uid}/demo-fix")
def demo_fix(uid: str, request: Request) -> dict:
    db = request.app.state.db
    bug = db.bug(uid)
    if bug is None:
        raise HTTPException(404, "No such bug")
    mission = db.mission(bug["mission_id"])
    if not mission["is_demo"] or not is_demo_shop(mission["target_url"]):
        raise HTTPException(409, "Demo fixes only work on the demo shop")
    planted = next((p for p in score.load_planted()
                    if p["rule"] == bug["rule"] and p["location"] == bug["location"]), None)
    if planted is None:
        raise HTTPException(404, "This bug isn't one of the demo shop's planted bugs")
    status = demo_call(mission["target_url"], f"/__demo/fix/{planted['id']}")
    return {"ok": True, "planted_bug": planted["id"], "status": status}


@router.post("/demo/reset")
def demo_reset(request: Request, body: ResetIn | None = None) -> dict:
    target = (body.target_url if body and body.target_url else None)
    if target is None:
        latest = request.app.state.db.one("SELECT target_url FROM missions WHERE is_demo=1 ORDER BY started_at DESC")
        target = latest["target_url"] if latest else DEFAULT_DEMO
    if not is_demo_shop(target):
        raise HTTPException(409, f"{target} isn't the demo shop")
    return {"ok": True, "target": target, "status": demo_call(target, "/__demo/reset")}


@router.get("/demo/status")
def demo_status(target_url: str = DEFAULT_DEMO) -> dict:
    return {"target": target_url, "is_demo": is_demo_shop(target_url)}


@router.get("/scoreboard")
def scoreboard() -> dict:
    if not score.SCOREBOARD.exists():
        return {"available": False, "message": "Run a scan to see results"}
    return {"available": True, **json.loads(score.SCOREBOARD.read_text(encoding="utf-8"))}
