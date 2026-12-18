"""Compare a mission's confirmed bugs with the demo shop's planted bugs.

  python tools/score.py [latest|<mission id>]

Writes web/public/scoreboard.json. A confirmed bug counts as found when its rule and
location match a planted bug; a confirmed bug with no match is a false alarm. Only this
tool reads planted_bugs.json; the agent never does.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


SCOREBOARD = ROOT / "web" / "public" / "scoreboard.json"


def load_planted() -> list[dict]:
    return json.loads((ROOT / "demo_shop" / "planted_bugs.json").read_text(encoding="utf-8"))


def build(report: dict, planted: list[dict]) -> dict:
    confirmed = [b for b in report["bugs"] if b["status"] == "confirmed"]
    found, matched = [], set()
    for p in planted:
        hit = next((b for b in confirmed if b["rule"] == p["rule"] and b["location"] == p["location"]
                    and b["id"] not in matched), None)
        if hit:
            matched.add(hit["id"])
            found.append({"planted": p["id"], "bug": hit["id"], "title": p["title"]})
    false_alarms = [{"bug": b["id"], "rule": b["rule"], "location": b["location"], "title": b["title"]}
                    for b in confirmed if b["id"] not in matched]
    board = {"run_id": report["mission_id"], "run_at": report.get("finished_at"), "planted": len(planted),
             "found": len(found), "false_alarms": len(false_alarms),
             "reproduced_twice": sum(1 for b in confirmed if b["id"] in matched and b["reproduced"] == "2/2"),
             "missed": [p["id"] for p in planted if p["id"] not in {f["planted"] for f in found}],
             "matches": found, "false_alarm_list": false_alarms}
    return board


def write(board: dict) -> Path:
    SCOREBOARD.parent.mkdir(parents=True, exist_ok=True)
    SCOREBOARD.write_text(json.dumps(board, indent=2, ensure_ascii=False), encoding="utf-8")
    return SCOREBOARD


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    which = sys.argv[1] if len(sys.argv) > 1 else "latest"
    missions = ROOT / "artifacts" / "missions"
    if which == "latest":
        done = sorted(p for p in missions.glob("m_*") if (p / "report.json").exists())
        if not done:
            sys.exit("No missions yet.")
        mission = done[-1]
    else:
        mission = missions / which
    report = json.loads((mission / "report.json").read_text(encoding="utf-8"))
    planted = load_planted()

    board = build(report, planted)
    false_alarms = board["false_alarm_list"]
    target = write(board)
    print(f"Found {board['found']}/{board['planted']} planted bugs · {board['false_alarms']} false alarm(s) · "
          f"missed: {', '.join(board['missed']) or 'none'}")
    for f in false_alarms:
        print(f"  false alarm: {f['bug']} {f['rule']} at {f['location']}: {f['title']}")
    print(f"Wrote {target}")


if __name__ == "__main__":
    main()
