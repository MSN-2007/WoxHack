"""Runs missions and re-tests in background threads and turns agent events into stored state.

Only one browser job runs at a time (a laptop demo doesn't need more), so a second
mission waits in "queued". Every agent event is written to the events table, which the
live stream reads; frames are saved as JPEGs and only announced by number.
"""
from __future__ import annotations

import json
import threading
import urllib.request
from pathlib import Path

from agent.config import Config
from agent.events import Emitter
from agent.orchestrator import Mission, new_mission_id, run_retest
from agent.reporter import health
from tools import score

from .db import DB, now

JOB_LOCK = threading.Lock()


def is_demo_shop(target: str) -> bool:
    """DemoKart answers /__demo/status. Demo controls (fix, reset) only appear for it."""
    try:
        with urllib.request.urlopen(target.rstrip("/") + "/__demo/status", timeout=2) as resp:
            return resp.status == 200 and isinstance(json.loads(resp.read()), dict)
    except Exception:
        return False


def demo_call(target: str, path: str) -> dict:
    request = urllib.request.Request(target.rstrip("/") + path, method="POST", data=b"")
    with urllib.request.urlopen(request, timeout=5) as resp:
        return json.loads(resp.read())


class Runs:
    def __init__(self, db: DB, config_factory=Config):
        self.db = db
        self.config_factory = config_factory
        self.active: dict[str, Mission] = {}
        self.frames: dict[str, tuple[int, Path]] = {}   # mission id -> (frame number, file)
        self.busy: dict[str, str] = {}                   # mission id -> "mission" or "retest"

    @property
    def artifact_dir(self) -> Path:
        return self.config_factory().artifact_dir

    def mission_dir(self, mission_id: str) -> Path:
        return self.artifact_dir / "missions" / mission_id

    # ------------------------------------------------------------ event handling

    def _sinks(self, mission_id: str) -> tuple[list, callable]:
        frames_dir = self.mission_dir(mission_id) / "frames"

        def store(event: dict) -> None:
            t, p = event["type"], event.get("payload", {})
            if t == "frame":
                return  # announced from memory by the stream, not stored
            if t == "scout.node":
                self.db.upsert_node(mission_id, p)
            elif t == "scout.edge":
                self.db.add_edge(mission_id, p)
            elif t == "scout.node.status":
                self.db.node_status(mission_id, p["key"], p["status"])
            elif t == "mission.state":
                self.db.update_mission(mission_id, status=p["state"])
            self.db.add_event(mission_id, event)
            if t == "bug.confirmed":
                self.db.save_bug(mission_id, p["bug"])
                self._emit_health(mission_id)

        def frame(seq: int, jpeg: bytes) -> None:
            n = self.frames.get(mission_id, (0, None))[0] + 1
            frames_dir.mkdir(parents=True, exist_ok=True)
            path = frames_dir / f"{n:05d}.jpg"
            path.write_bytes(jpeg)
            self.frames[mission_id] = (n, path)

        return [store], frame

    def _emit_health(self, mission_id: str) -> dict:
        records = [b["record"] | {"retest": {"status": b["retest_status"]}} if b["retest_status"] else b["record"]
                   for b in self.db.bugs(mission_id)]
        h = health(records)
        self.db.update_mission(mission_id, health=h)
        self.db.add_event(mission_id, {"type": "health", "payload": {"score": h["score"], "counts": h["open"]},
                                       "at": now()})
        return h

    def _sync_report(self, mission_id: str) -> dict | None:
        path = self.mission_dir(mission_id) / "report.json"
        if not path.exists():
            return None
        report = json.loads(path.read_text(encoding="utf-8"))
        for bug in report.get("bugs", []):
            self.db.save_bug(mission_id, bug)
        return report

    # ------------------------------------------------------------ missions

    def start_mission(self, target: str, mission_type: str, personas: list[str] | None, budget: dict,
                      owner_confirmed: bool, project_id: str | None = None, labs: list[str] | None = None,
                      login: dict | None = None) -> str:
        mission_id = new_mission_id()
        while self.db.mission(mission_id):
            mission_id += "x"
        config = self.config_factory()
        for key in ("max_pages", "max_actions", "max_seconds"):
            if budget.get(key):
                setattr(config, key, int(budget[key]))
        demo = is_demo_shop(target)
        self.db.create_mission(mission_id, target, mission_type, personas,
                               {"max_pages": config.max_pages, "max_actions": config.max_actions,
                                "max_seconds": config.max_seconds}, demo)
        sinks, frame = self._sinks(mission_id)
        emitter = Emitter(sinks, frame_sink=frame, frame_interval=0.5)
        project = self.db.project(project_id) if project_id else None
        if project:
            self.db.update_mission(mission_id, project_id=project_id)
        mission = Mission(target, mission_type, personas, owner_confirmed=owner_confirmed, config=config,
                          emitter=emitter, mission_id=mission_id,
                          priority_routes=(project["risk"] or {}).get("risky_routes") if project else None,
                          labs=labs, login=login)
        self.active[mission_id] = mission
        threading.Thread(target=self._run_mission, args=(mission, demo), daemon=True).start()
        return mission_id

    def _run_mission(self, mission: Mission, demo: bool) -> None:
        mission.emitter.emit("mission.state", state="queued", mission_id=mission.id)
        with JOB_LOCK:
            self.busy[mission.id] = "mission"
            try:
                if mission.cancel_event.is_set():
                    mission.set_state("cancelled")
                    report = {"status": "cancelled"}
                else:
                    report = mission.run()
                self._sync_report(mission.id)
                self.db.update_mission(
                    mission.id, status=report.get("status", "failed"), finished_at=report.get("finished_at", now()),
                    health=report.get("health"), counts=report.get("counts"), untested=report.get("untested"),
                    stats=report.get("stats"), error=report.get("error"))
                if demo and report.get("status") == "completed" and mission.mission_type == "full":
                    board = score.build(report, score.load_planted())
                    score.write(board)
                    self.db.add_event(mission.id, {"type": "scoreboard", "payload": board, "at": now()})
            except Exception as exc:
                self.db.update_mission(mission.id, status="failed", error=str(exc), finished_at=now())
                self.db.add_event(mission.id, {"type": "mission.state", "payload": {"state": "failed"}, "at": now()})
            finally:
                self.busy.pop(mission.id, None)
                self.active.pop(mission.id, None)

    def cancel(self, mission_id: str) -> bool:
        mission = self.active.get(mission_id)
        if mission is None:
            return False
        mission.cancel()
        return True

    # ------------------------------------------------------------ re-tests

    def start_retest(self, mission_id: str, bug_nos: list[str] | None) -> None:
        threading.Thread(target=self._run_retest, args=(mission_id, bug_nos), daemon=True).start()

    def _run_retest(self, mission_id: str, bug_nos: list[str] | None) -> None:
        sinks, frame = self._sinks(mission_id)
        emitter = Emitter(sinks, frame_sink=frame, frame_interval=0.5)
        started = now()
        with JOB_LOCK:
            self.busy[mission_id] = "retest"
            try:
                result = run_retest(self.mission_dir(mission_id), bug_nos, emitter=emitter,
                                    headed=self.config_factory().headed)
                report = self._sync_report(mission_id) or {}
                for r in result["results"]:
                    self.db.add_retest(f"{mission_id}-{r['id']}", r, started)
                # a map node is green only when every bug at that location is fixed
                open_at: dict[str, bool] = {}
                for bug in report.get("bugs", []):
                    still_open = bug.get("retest", {}).get("status") != "fixed"
                    open_at[bug["location"]] = open_at.get(bug["location"], False) or still_open
                for location, still_open in open_at.items():
                    self.db.node_status(mission_id, location, "bug" if still_open else "fixed")
                self._emit_health(mission_id)
            except Exception as exc:
                self.db.add_event(mission_id, {"type": "retest.failed", "payload": {"error": str(exc)}, "at": now()})
            finally:
                self.busy.pop(mission_id, None)
                # sent last, once the database and the busy flag are up to date, so a page that
                # reloads on this event never reads the state from before the re-test
                self.db.add_event(mission_id, {"type": "retest.saved", "payload": {"bug_ids": bug_nos}, "at": now()})
