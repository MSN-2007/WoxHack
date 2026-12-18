"""Human vs AI Duel (DemoKart only): people on their phones and the AI attack the shop for 60 seconds."""
from __future__ import annotations

import json
import os
import socket
import urllib.request

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from tools import score

from ..runs import demo_call, is_demo_shop

router = APIRouter(prefix="/api/duel", tags=["duel"])
DEFAULT_DEMO = "http://127.0.0.1:8000"


class DuelIn(BaseModel):
    seconds: int = 60
    target_url: str = DEFAULT_DEMO


def lan_address() -> str:
    """This laptop's address on the local network (no packet is sent)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def _demo(target: str) -> str:
    if not is_demo_shop(target):
        raise HTTPException(409, "The duel only runs against DemoKart. Start it with: uvicorn demo_shop.app:app --host 0.0.0.0 --port 8000")
    return target


@router.post("/start")
def start(body: DuelIn, request: Request) -> dict:
    if os.getenv("BMA_HOSTED") == "1":
        raise HTTPException(409, "The duel runs on the team laptop, so phones can reach the shop over its hotspot")
    target = _demo(body.target_url)
    seconds = max(20, min(body.seconds, 300))
    state = demo_call(target, f"/__demo/duel/start?seconds={seconds}")
    mission_id = request.app.state.runs.start_mission(target, "full", None, {"max_seconds": seconds}, True)
    request.app.state.duel_mission = mission_id
    return {**state, "mission_id": mission_id}


@router.post("/reset")
def reset(request: Request, body: DuelIn | None = None) -> dict:
    target = _demo((body or DuelIn()).target_url)
    mission_id = getattr(request.app.state, "duel_mission", None)
    if mission_id:
        request.app.state.runs.cancel(mission_id)
    return demo_call(target, "/__demo/duel/reset")


@router.get("/state")
def state(request: Request, target_url: str = DEFAULT_DEMO) -> dict:
    try:
        with urllib.request.urlopen(target_url.rstrip("/") + "/__demo/duel", timeout=3) as resp:
            data = json.loads(resp.read())
    except Exception as exc:
        raise HTTPException(503, "DemoKart isn't reachable") from exc
    port = target_url.rsplit(":", 1)[-1].strip("/") if target_url.count(":") > 1 else "80"
    planted = {p["id"]: p["title"] for p in score.load_planted()}
    return {**data, "join_url": f"http://{lan_address()}:{port}/play", "planted": planted,
            "mission_id": getattr(request.app.state, "duel_mission", None)}
