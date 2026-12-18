"""DemoCampus: a demo student portal with planted bugs, served by DemoKart's server at /campus/.

The kind of problems students report on real campus portals, planted on purpose so BreakMyApp has
a second, non-shop app to find them in. All names and data are made up.

  C01  "Library" link leads to a missing page            DEAD_LINK
  C02  A course with no classes yet shows "NaN%"          BROKEN_VALUE
  C03  Unknown course code shows a Python traceback      LEAKED_ERROR_DETAILS
  C04  Empty leave request is accepted                   EMPTY_FORM_ACCEPTED
  C05  A huge number of leave days crashes the server    API_SERVER_ERROR
  C06  Feedback is shown as raw HTML                     HTML_INJECTION

Its API description is /campus/openapi.json, separate from DemoKart's, so DemoKart's own
tests never touch it (and its 13/13 answer key is unchanged).
"""
from __future__ import annotations

import html
from datetime import date, timedelta

from fastapi import APIRouter, HTTPException
from fastapi.openapi.utils import get_openapi
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel

router = APIRouter(prefix="/campus")
STUDENT = {"id": "S1024", "name": "Aarav Demo", "programme": "B.Tech CSE, Year 2"}
COURSES = {
    "CS201": {"name": "Data Structures", "held": 32, "attended": 29},
    "CS205": {"name": "Web Technologies", "held": 28, "attended": 21},
    "MA202": {"name": "Probability", "held": 30, "attended": 27},
    "DT101": {"name": "Design Thinking", "held": 0, "attended": 0},   # starts next week
}
LEAVES: list[dict] = []
FEEDBACK: list[str] = []

STYLE = """*{box-sizing:border-box}body{margin:0;font-family:system-ui,Segoe UI,Arial,sans-serif;background:#f4f6fb;color:#1c2333}
header{background:#1d3a8a;color:#fff;padding:14px 28px;display:flex;gap:24px;align-items:center}
header b{font-size:18px}header a{color:#dfe6ff;text-decoration:none;font-size:14px}main{max-width:960px;margin:24px auto;padding:0 20px}
.card{background:#fff;border:1px solid #dde3f0;border-radius:10px;padding:20px;margin-bottom:18px}
table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #eef1f7;text-align:left}
input,textarea{width:100%;padding:9px;border:1px solid #c8d0e2;border-radius:6px;font:inherit}label{display:block;margin-top:10px;font-size:14px}
button{margin-top:14px;background:#1d3a8a;color:#fff;border:0;border-radius:6px;padding:10px 18px;font:inherit;cursor:pointer}
.msg{margin-top:12px;font-size:14px}pre{white-space:pre-wrap;background:#fff4f4;color:#9b1c1c;padding:10px;border-radius:6px}"""


def page(title: str, body: str) -> HTMLResponse:
    return HTMLResponse(f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title} · DemoCampus</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>{STYLE}</style></head><body>
<header><b>DemoCampus</b><span style="font-size:12px;color:#b9c6ff">a MyCamu-style student portal (demo, not affiliated)</span><a href="/campus/">Dashboard</a><a href="/campus/attendance">Attendance</a>
<a href="/campus/leave">Leave</a><a href="/campus/feedback">Feedback</a><a href="/campus/library">Library</a></header>
<main>{body}</main></body></html>""")


def percent(c: dict) -> str:
    # BUG C02: no classes held yet divides 0 by 0 and prints "NaN%"
    value = c["attended"] / c["held"] * 100 if c["held"] else float("nan")
    return f"{value:.0f}%" if value == value else "NaN%"


@router.get("/", response_class=HTMLResponse)
def dashboard():
    rows = "".join(f"<tr><td>{k}</td><td>{html.escape(c['name'])}</td><td>{percent(c)}</td></tr>" for k, c in COURSES.items())
    return page("Dashboard", f"""<h1>Welcome, {STUDENT['name']}</h1><div class="card"><p>{STUDENT['programme']} · ID {STUDENT['id']}</p></div>
<div class="card"><h2>Attendance this term</h2><table><tr><th>Code</th><th>Course</th><th>Attendance</th></tr>{rows}</table></div>""")


@router.get("/attendance", response_class=HTMLResponse)
def attendance_page():
    return page("Attendance", """<h1>Attendance</h1><div class="card"><form onsubmit="return false">
<label for="course">Course code</label><input id="course" name="course" placeholder="e.g. CS201">
<button id="check" type="button">Check attendance</button></form><div id="out" class="msg"></div></div>
<script>
document.getElementById('check').onclick = async () => {
  const r = await fetch('/campus/api/attendance?course=' + encodeURIComponent(document.getElementById('course').value));
  const d = await r.json(); const out = document.getElementById('out');
  if (r.ok) out.textContent = d.course + ': ' + d.attendance;
  else { const p = document.createElement('pre'); p.textContent = d.detail; out.replaceChildren(p); }
};
</script>""")


@router.get("/api/attendance")
def attendance(course: str = ""):
    code = course.strip().upper()
    if code not in COURSES:
        # BUG C03: the raw Python error, file path and line number go straight to the student
        return JSONResponse(status_code=500, content={"detail": (
            "Traceback (most recent call last):\n"
            '  File "/srv/campus/views/attendance.py", line 42, in lookup\n'
            "    record = COURSES[code]\n"
            f"KeyError: '{code}'")})
    c = COURSES[code]
    return {"course": code, "name": c["name"], "attendance": percent(c)}


class LeaveIn(BaseModel):
    start: str = ""
    days: int = 1
    reason: str = ""


@router.get("/leave", response_class=HTMLResponse)
def leave_page():
    items = "".join(f"<li>{html.escape(l['start'] or '(no date)')} · {l['days']} day(s) · {html.escape(l['reason'] or '(no reason)')}</li>" for l in LEAVES)
    return page("Leave", f"""<h1>Apply for leave</h1><div class="card"><form onsubmit="return false">
<label for="lv-start">From</label><input id="lv-start" name="start" type="date">
<label for="lv-days">Number of days</label><input id="lv-days" name="days" type="number" value="1">
<label for="lv-reason">Reason</label><textarea id="lv-reason" name="reason" rows="3"></textarea>
<button id="apply-leave" type="button">Submit request</button></form><p id="msg" class="msg"></p></div>
<div class="card"><h2>Your requests</h2><ul>{items or '<li>None yet.</li>'}</ul></div>
<script>
document.getElementById('apply-leave').onclick = async () => {{
  const r = await fetch('/campus/api/leave', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{start: document.getElementById('lv-start').value, days: Number(document.getElementById('lv-days').value || 0),
                          reason: document.getElementById('lv-reason').value}})}});
  let d = {{}}; try {{ d = await r.json(); }} catch (e) {{}}
  document.getElementById('msg').textContent = r.ok ? d.message : (d.detail || 'Something went wrong');
}};
</script>""")


@router.post("/api/leave", status_code=201)
def apply_leave(body: LeaveIn):
    # BUG C04: no check that a date and a reason were given
    start = date.fromisoformat(body.start) if body.start else date.today()
    end = start + timedelta(days=body.days)   # BUG C05: a huge number of days overflows and crashes (HTTP 500)
    LEAVES.append({"start": body.start, "days": body.days, "reason": body.reason, "until": end.isoformat()})
    return {"message": f"Leave request submitted until {end.isoformat()}"}


class FeedbackIn(BaseModel):
    comment: str = ""


@router.get("/feedback", response_class=HTMLResponse)
def feedback_page():
    # BUG C06: comments are put into the page as raw HTML
    items = "".join(f"<li>{c}</li>" for c in FEEDBACK)
    return page("Feedback", f"""<h1>Course feedback</h1><div class="card"><form onsubmit="return false">
<label for="fb-comment">Your feedback</label><textarea id="fb-comment" name="comment" rows="3"></textarea>
<button id="send-feedback" type="button">Send feedback</button></form><p id="msg" class="msg"></p></div>
<div class="card"><h2>Recent feedback</h2><ul>{items or '<li>No feedback yet.</li>'}</ul></div>
<script>
document.getElementById('send-feedback').onclick = async () => {{
  const r = await fetch('/campus/api/feedback', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{comment: document.getElementById('fb-comment').value}})}});
  const d = await r.json();
  document.getElementById('msg').textContent = r.ok ? d.message : (d.detail || 'Something went wrong');
}};
</script>""")


@router.post("/api/feedback", status_code=201)
def send_feedback(body: FeedbackIn):
    text = body.comment.strip()
    if not text:
        raise HTTPException(422, "Write some feedback first")
    if len(text) > 1000:
        raise HTTPException(422, "Feedback can be up to 1,000 characters")
    FEEDBACK.append(text)
    return {"message": "Thanks for your feedback!"}


@router.get("/api/student")
def student():
    return STUDENT


def reset() -> None:
    LEAVES.clear()
    FEEDBACK.clear()


def openapi_spec() -> dict:
    """Campus-only API description (full paths, so it joins cleanly with the site's origin)."""
    routes = [r for r in router.routes if str(getattr(r, "path", "")).startswith("/campus/api")]
    return get_openapi(title="DemoCampus", version="1.0", routes=routes)


@router.get("/openapi.json", include_in_schema=False)
def campus_openapi():
    return openapi_spec()
