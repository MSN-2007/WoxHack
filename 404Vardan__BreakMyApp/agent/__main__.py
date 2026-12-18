"""BreakMyApp command line.

  python -m agent scan http://127.0.0.1:8000 [--mission full|checkout|cart|signup] [--headed]
  python -m agent retest [latest|<mission id>] [--bug BUG-1 ...] [--headed]
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from .config import Config, load_dotenv
from .events import Emitter
from .orchestrator import Mission, run_retest

COLOURS = {"bug": "\033[1;31m", "confirmed": "\033[1;31m", "fixed": "\033[1;32m", "warn": "\033[33m",
           "error": "\033[31m", "action": "\033[35m", "phase": "\033[1;36m", "dim": "\033[2m", "info": "\033[0m"}


def out(text: str, kind: str = "info") -> None:
    print(f"{COLOURS.get(kind, '')}{text}\033[0m", flush=True)


def printer(event: dict) -> None:
    t, p = event["type"], event["payload"]
    if t == "mission.state":
        out(f"==> {p['state'].upper()}", "phase")
    elif t == "step":
        who = p.get("persona", "scout")
        out(f"  [{who:11}] {p['narration']}", {"bug": "bug", "warn": "warn", "error": "error",
                                                 "action": "dim", "blocked": "warn"}.get(p.get("kind"), "info"))
    elif t == "attack.start":
        out(f"  [{p['persona']:11}] > {p['narration']}", "action")
    elif t == "suspect":
        out(f"   ? suspect {p['rule']} at {p['location']}: {p['evidence']}", "warn")
    elif t == "bug.confirmed":
        b = p["bug"]
        out(f"   ✗ CONFIRMED {b['id']} {b['severity'].upper()} {b['title']} ({b['reproduced']})", "confirmed")
    elif t == "bug.suspected":
        out(f"   ~ suspected (1/2) {p['rule']} at {p['location']}", "warn")
    elif t == "bug.discarded":
        out(f"   · discarded {p['rule']} at {p['location']} (0/2)", "dim")
    elif t in ("automation_error", "environment_issue"):
        out(f"   ! {t.replace('_', ' ')}: {p.get('error')}", "warn")
    elif t == "retest.result":
        kind = {"fixed": "fixed", "still_broken": "confirmed"}.get(p["status"], "warn")
        out(f"   {p['bug_id']:7} {p['status'].upper().replace('_', ' '):13} ({p['reproduced']})", kind)


def latest_mission(root: Path) -> Path:
    missions = sorted(p for p in (root / "missions").glob("m_*") if (p / "report.json").exists())
    if not missions:
        sys.exit("No missions yet. Run: python -m agent scan <url>")
    return missions[-1]


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    os.system("")  # colour codes in older Windows consoles
    load_dotenv()
    parser = argparse.ArgumentParser(prog="python -m agent", description="BreakMyApp QA agent")
    sub = parser.add_subparsers(dest="command", required=True)
    p_scan = sub.add_parser("scan", help="map an app, attack it, prove bugs and write a report")
    p_scan.add_argument("url")
    p_scan.add_argument("--mission", default="full", choices=["full", "checkout", "cart", "signup"])
    p_scan.add_argument("--personas", help="comma-separated: hacker,impatient,grandparent,api")
    p_scan.add_argument("--headed", action="store_true", help="show the browser while it works")
    p_scan.add_argument("--i-own-this-app", action="store_true",
                        help="allow a host that isn't on the allowlist (only for apps you own or may test)")
    p_re = sub.add_parser("retest", help="replay a mission's bugs to check fixes")
    p_re.add_argument("mission", nargs="?", default="latest")
    p_re.add_argument("--bug", action="append", help="only this bug (repeatable)")
    p_re.add_argument("--headed", action="store_true")
    args = parser.parse_args()

    config = Config()
    config.headed = config.headed or args.headed
    emitter = Emitter([printer])

    if args.command == "scan":
        personas = [p.strip() for p in args.personas.split(",")] if args.personas else None
        mission = Mission(args.url, args.mission, personas, owner_confirmed=args.i_own_this_app,
                          config=config, emitter=emitter)
        report = mission.run()
        if report.get("status") == "failed":
            sys.exit(f"Mission failed: {report.get('error')}")
        out("\nBug report, most serious first", "phase")
        for b in report["bugs"]:
            out(f"  {b['id']:7} {b['severity'].upper():9} {b['title']}", "confirmed")
            out(f"          {b['impact']}", "dim")
        c, s = report["counts"], report["stats"]
        out(f"\n{c['confirmed']} confirmed · {c['suspected']} suspected · {c['discarded']} discarded · "
            f"{s['pages']} pages · {s['ui_attacks']} UI attacks · {s['api_requests']} API requests · "
            f"{report['elapsed_seconds']}s")
        out(f"Health {report['health']['score']}/100", "phase")
        out(f"Report: {mission.dir / 'report.md'}")
    else:
        root = config.artifact_dir
        mission_dir = latest_mission(root) if args.mission == "latest" else root / "missions" / args.mission
        out(f"==> RE-TEST {mission_dir.name}", "phase")
        result = run_retest(mission_dir, args.bug, emitter=emitter, headed=config.headed)
        fixed = sum(r["status"] == "fixed" for r in result["results"])
        out(f"\n{fixed} of {len(result['results'])} fixed · Health {result['health']['score']}/100",
            "fixed" if fixed == len(result["results"]) else "info")


if __name__ == "__main__":
    main()
