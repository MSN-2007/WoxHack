"""Human vs AI Duel: DemoKart records which planted bugs each side triggers.

This is DemoKart watching itself (it knows its own planted bugs), not the agent: the agent never
reads planted_bugs.json. Requests from BreakMyApp carry the X-BreakMyApp-Agent header and count for
the AI; everyone else counts as a human, by the nickname they chose on /play.
"""
from __future__ import annotations

import threading
import time
import uuid

LOCK = threading.Lock()
STATE: dict = {"id": None, "started": None, "ends": None, "events": []}
RATE: dict[str, list[float]] = {}
HUMAN_RATE = 8          # requests per second per phone during a duel


def side(request) -> str:
    return "ai" if request.headers.get("x-breakmyapp-agent") else "human"


def nickname(request) -> str:
    return "AI" if side(request) == "ai" else (request.cookies.get("nick") or "Guest")[:20]


def active() -> bool:
    return bool(STATE["id"]) and time.time() < STATE["ends"]


def hit(request, bug: str) -> None:
    """Record a planted bug as triggered. Each bug counts once per side."""
    if not active():
        return
    s = side(request)
    with LOCK:
        if any(e["side"] == s and e["bug"] == bug for e in STATE["events"]):
            return
        STATE["events"].append({"side": s, "bug": bug, "nickname": nickname(request),
                                "at": round(time.time() - STATE["started"], 1)})


def too_fast(request) -> bool:
    if not active() or side(request) == "ai":
        return False
    key = request.client.host if request.client else "?"
    now = time.time()
    recent = [t for t in RATE.get(key, []) if now - t < 1]
    recent.append(now)
    RATE[key] = recent
    return len(recent) > HUMAN_RATE


def start(seconds: int) -> dict:
    with LOCK:
        STATE.update(id=uuid.uuid4().hex[:8], started=time.time(), ends=time.time() + seconds, events=[])
        RATE.clear()
    return state()


def reset() -> dict:
    with LOCK:
        STATE.update(id=None, started=None, ends=None, events=[])
    return state()


def state() -> dict:
    left = max(0.0, STATE["ends"] - time.time()) if STATE["id"] else 0.0
    return {"id": STATE["id"], "running": active(), "seconds_left": round(left, 1),
            "events": list(STATE["events"]),
            "score": {s: sum(1 for e in STATE["events"] if e["side"] == s) for s in ("human", "ai")}}
