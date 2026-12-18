from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any, Dict, List, Tuple

from .models import Bug

CRAWLER_URL = "http://localhost:8001/crawl"


def _fallback_routes(target_url: str) -> List[str]:
    return [
        "/",
        "/login",
        "/dashboard",
        "/api/submit",
        "/api/users",
        "/settings",
    ]


def _fallback_bugs() -> List[Dict[str, Any]]:
    return [
        Bug(
            id="bug-1",
            title="Missing authentication on /api/submit",
            severity="critical",
            type="api_fuzz",
            replay_steps=[
                "Send POST /api/submit without an Authorization header",
                "Observe HTTP 200 with a persisted record",
            ],
            evidence_log="[mock] POST /api/submit -> 200 OK (expected 401 Unauthorized)",
            screenshot_path="/screenshots/bug-1.png",
            status="open",
        ).model_dump(),
        Bug(
            id="bug-2",
            title="Unhandled exception surfaced on /dashboard",
            severity="high",
            type="console",
            replay_steps=[
                "Navigate to /dashboard with an empty query string",
                "Open the browser console and inspect the error",
            ],
            evidence_log="[mock] console.error: TypeError: Cannot read property 'id' of undefined",
            screenshot_path="/screenshots/bug-2.png",
            status="open",
        ).model_dump(),
        Bug(
            id="bug-3",
            title="Client-side validation bypass on /login",
            severity="medium",
            type="ui",
            replay_steps=[
                "Disable JavaScript validation on /login",
                "Submit an empty email and password",
            ],
            evidence_log="[mock] Form submitted with empty credentials; server accepted the request.",
            screenshot_path="/screenshots/bug-3.png",
            status="open",
        ).model_dump(),
    ]


def call_crawler(
    target_url: str, risk_checklist: List[Any] | None = None
) -> Tuple[List[str], List[Dict[str, Any]], str, bool]:
    payload = json.dumps(
        {"target_url": target_url, "risk_checklist": risk_checklist or []}
    ).encode("utf-8")
    request = urllib.request.Request(
        CRAWLER_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            data = json.loads(response.read().decode("utf-8"))
        routes = data.get("discovered_routes") or data.get("routes") or _fallback_routes(target_url)
        crawler_bugs = data.get("bugs") if isinstance(data.get("bugs"), list) else []
        evidence = f"Crawler response received from {CRAWLER_URL}."
        return [str(r) for r in routes], crawler_bugs, evidence, True
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, ValueError, OSError) as exc:
        return (
            _fallback_routes(target_url),
            [],
            f"[crawler offline] Crawler unreachable ({exc}); using local mock surface map.",
            False,
        )


def fuzz_routes(routes: List[str]) -> List[Dict[str, Any]]:
    bugs = _fallback_bugs()
    api_routes = [r for r in routes if r.startswith("/api/")]
    if api_routes:
        bugs[0]["evidence_log"] = (
            f"[mock] POST {api_routes[0]} -> 200 OK (expected 401 Unauthorized)"
        )
        bugs[0]["replay_steps"] = [
            f"Send POST {api_routes[0]} without an Authorization header",
            "Observe HTTP 200 with a persisted record",
        ]
    return bugs


def score_after_qa(current_score: int, bugs: List[Dict[str, Any]]) -> int:
    if not bugs:
        return max(85, min(100, int(current_score) + 45))
    penalties = {"critical": 12, "high": 8, "medium": 4}
    deduction = sum(penalties.get(b.get("severity", "medium"), 4) for b in bugs)
    return max(0, min(100, int(current_score) + 30 - deduction))


def score_after_retest(current_score: int, fixed: bool, severity: str) -> int:
    gains = {"critical": 12, "high": 8, "medium": 4}
    delta = gains.get(severity, 4) if fixed else 0
    return max(0, min(100, int(current_score) + delta))
