"""Export one real test as a static recording for the dashboard (web/public/recorded/).

When the live lab can't be reached, the dashboard replays this recording and labels it
"Recorded run". Nothing is invented: the data, events, frames and screenshots all come from
a real mission saved by the backend.

  python tools/export_recording.py [mission_id]      (backend running on port 8100)
"""
from __future__ import annotations

import json
import shutil
import sqlite3
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "http://127.0.0.1:8100"
OUT = ROOT / "web" / "public" / "recorded"
ARTIFACTS = ROOT / "artifacts"
FRAME_STEP = 2          # keep every 2nd frame to keep the site small


def get(path: str):
    with urllib.request.urlopen(API + path, timeout=30) as resp:
        return json.loads(resp.read())


def ts(value: str) -> float:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


def main() -> None:
    missions = get("/api/missions")
    mission_id = sys.argv[1] if len(sys.argv) > 1 else next(
        m["id"] for m in missions if m["is_demo"] and m["status"] == "completed")
    mission = get(f"/api/missions/{mission_id}")
    bugs = get(f"/api/bugs?mission_id={mission_id}")
    details = {b["uid"]: get(f"/api/bugs/{b['uid']}") for b in bugs}
    bundle = {
        "mission_id": mission_id,
        "recorded_at": mission["started_at"],
        "missions": [m for m in missions if m["id"] == mission_id],
        "mission": mission,
        "map": get(f"/api/missions/{mission_id}/map"),
        "bugs": bugs,
        "bug_details": details,
        "scoreboard": get("/api/scoreboard"),
        "promises": get(f"/api/missions/{mission_id}/promises").get("promises", []),
        "labs": get(f"/api/missions/{mission_id}/labs").get("labs", []),
    }

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "frames").mkdir(parents=True)

    # screenshots the bug pages show (traces stay out: too large for a website)
    for bug in details.values():
        shot = bug["evidence"].get("screenshot") or ""
        anchor = shot or bug["evidence"].get("trace") or ""
        reels = [Path(anchor).parent.as_posix() + f"/reel_{f}.mp4" for f in ("16x9", "9x16")] if anchor else []
        for f in ("16x9", "9x16"):   # make the reels now so the recording can show them
            try:
                urllib.request.urlopen(f"{API}/api/bugs/{bug['uid']}/reel?format={f}", timeout=120).read()
            except Exception:
                pass
        for path in [shot, (bug.get("retest") or {}).get("screenshot"), *reels]:
            if path and (ARTIFACTS / path).exists():
                dest = OUT / "artifacts" / path
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ARTIFACTS / path, dest)

    # events from the database, plus frame events rebuilt from the saved frames' times
    db = sqlite3.connect(ROOT / "breakmyapp.db")
    rows = db.execute("SELECT id, seq, type, payload, created_at FROM events WHERE mission_id=? ORDER BY id",
                      (mission_id,)).fetchall()
    events = [{"id": r[0], "type": r[2], "seq": r[1], "payload": json.loads(r[3]), "at": r[4], "t": ts(r[4])}
              for r in rows]
    frames = sorted((ARTIFACTS / "missions" / mission_id / "frames").glob("*.jpg"))
    for f in frames:
        n = int(f.stem)
        if (n - 1) % FRAME_STEP == 0:
            shutil.copy2(f, OUT / "frames" / f"{n}.jpg")
            events.append({"id": 0, "type": "frame", "payload": {"seq": n}, "at": None, "t": f.stat().st_mtime})
    events.sort(key=lambda e: e["t"])
    start = events[0]["t"]
    for i, e in enumerate(events):
        e["t"] = round(e["t"] - start, 2)
        e["id"] = i + 1
    bundle["frame_step"] = FRAME_STEP

    (OUT / "bundle.json").write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
    (OUT / "events.json").write_text(json.dumps(events, ensure_ascii=False), encoding="utf-8")
    size = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"Recorded {mission_id}: {len(bugs)} bugs, {len(events)} events, "
          f"{len(list((OUT / 'frames').glob('*.jpg')))} frames, {size / 1e6:.1f} MB -> {OUT}")


if __name__ == "__main__":
    main()
