"""SQLite storage: missions, their events, the app map, bugs and re-tests.

One file (BMA_DB_PATH, default ./breakmyapp.db). Missions run in background threads,
so every access goes through one lock-guarded connection.
"""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS missions (
  id TEXT PRIMARY KEY, target_url TEXT, mission_type TEXT, personas TEXT, status TEXT, budget TEXT,
  started_at TEXT, finished_at TEXT, health TEXT, counts TEXT, untested TEXT, stats TEXT, error TEXT,
  is_demo INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, mission_id TEXT, seq INTEGER, type TEXT, payload TEXT, created_at TEXT
);
CREATE INDEX IF NOT EXISTS events_mission ON events (mission_id, id);
CREATE TABLE IF NOT EXISTS app_nodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, mission_id TEXT, kind TEXT, key TEXT, label TEXT, status TEXT,
  source TEXT, meta TEXT, UNIQUE (mission_id, key)
);
CREATE TABLE IF NOT EXISTS app_edges (
  id INTEGER PRIMARY KEY AUTOINCREMENT, mission_id TEXT, from_node TEXT, to_node TEXT, kind TEXT,
  UNIQUE (mission_id, from_node, to_node, kind)
);
CREATE TABLE IF NOT EXISTS bugs (
  id TEXT PRIMARY KEY, mission_id TEXT, bug_no TEXT, rule TEXT, title TEXT, severity TEXT, status TEXT,
  persona TEXT, location TEXT, expected TEXT, actual TEXT, steps TEXT, evidence TEXT, reproduced TEXT,
  impact TEXT, fix_prompt TEXT, explanation TEXT, signature TEXT, occurrences INTEGER, created_at TEXT,
  retest_status TEXT, record TEXT
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, path TEXT UNIQUE, connected_at TEXT, risk TEXT
);
CREATE TABLE IF NOT EXISTS retests (
  id INTEGER PRIMARY KEY AUTOINCREMENT, bug_id TEXT, started_at TEXT, finished_at TEXT, result TEXT,
  runs TEXT, evidence TEXT
);
"""

JSON_FIELDS = {"risk", "personas", "budget", "health", "counts", "untested", "stats", "payload", "meta", "steps",
               "evidence", "record", "runs"}


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class DB:
    def __init__(self, path: str | Path | None = None):
        self.path = Path(path or os.getenv("BMA_DB_PATH", "./breakmyapp.db"))
        self.lock = threading.Lock()
        self.conn = sqlite3.connect(self.path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        with self.lock:
            self.conn.executescript(SCHEMA)
            if "project_id" not in {r[1] for r in self.conn.execute("PRAGMA table_info(missions)")}:
                self.conn.execute("ALTER TABLE missions ADD COLUMN project_id TEXT")
            # Missions left running by a server that stopped can never finish.
            self.conn.execute("UPDATE missions SET status='failed', error='server restarted' "
                              "WHERE status NOT IN ('completed','cancelled','failed')")
            self.conn.commit()

    # ------------------------------------------------------------ helpers

    @staticmethod
    def _row(row: sqlite3.Row | None) -> dict | None:
        if row is None:
            return None
        out = dict(row)
        for key in JSON_FIELDS & out.keys():
            if isinstance(out[key], str):
                try:
                    out[key] = json.loads(out[key])
                except ValueError:
                    pass
        return out

    def execute(self, sql: str, params: tuple = ()) -> sqlite3.Cursor:
        with self.lock:
            cur = self.conn.execute(sql, params)
            self.conn.commit()
            return cur

    def one(self, sql: str, params: tuple = ()) -> dict | None:
        with self.lock:
            return self._row(self.conn.execute(sql, params).fetchone())

    def all(self, sql: str, params: tuple = ()) -> list[dict]:
        with self.lock:
            return [self._row(r) for r in self.conn.execute(sql, params).fetchall()]

    # ------------------------------------------------------------ missions

    def create_mission(self, mission_id: str, target: str, mission_type: str, personas, budget: dict,
                       is_demo: bool) -> None:
        self.execute("INSERT INTO missions (id, target_url, mission_type, personas, status, budget, started_at, "
                     "is_demo) VALUES (?,?,?,?,?,?,?,?)",
                     (mission_id, target, mission_type, json.dumps(personas), "queued", json.dumps(budget), now(),
                      int(is_demo)))

    def update_mission(self, mission_id: str, **fields) -> None:
        if not fields:
            return
        cols = ", ".join(f"{k}=?" for k in fields)
        values = [json.dumps(v) if k in JSON_FIELDS else v for k, v in fields.items()]
        self.execute(f"UPDATE missions SET {cols} WHERE id=?", (*values, mission_id))

    def mission(self, mission_id: str) -> dict | None:
        return self.one("SELECT * FROM missions WHERE id=?", (mission_id,))

    # ------------------------------------------------------------ events

    def add_event(self, mission_id: str, event: dict) -> int:
        cur = self.execute("INSERT INTO events (mission_id, seq, type, payload, created_at) VALUES (?,?,?,?,?)",
                           (mission_id, event.get("seq"), event["type"],
                            json.dumps(event.get("payload", {}), ensure_ascii=False, default=str), event.get("at", now())))
        return cur.lastrowid

    def events_after(self, mission_id: str, after: int, limit: int = 500) -> list[dict]:
        return self.all("SELECT id, seq, type, payload, created_at FROM events WHERE mission_id=? AND id>? "
                        "ORDER BY id LIMIT ?", (mission_id, after, limit))

    # ------------------------------------------------------------ map

    def upsert_node(self, mission_id: str, node: dict) -> None:
        self.execute("INSERT INTO app_nodes (mission_id, kind, key, label, status, source, meta) VALUES (?,?,?,?,?,?,?) "
                     "ON CONFLICT (mission_id, key) DO UPDATE SET label=excluded.label, status=excluded.status, "
                     "meta=excluded.meta",
                     (mission_id, node["kind"], node["key"], node["label"], node["status"], node.get("source"),
                      json.dumps(node.get("meta", {}))))

    def node_status(self, mission_id: str, key: str, status: str) -> None:
        rank = {"ok": 0, "suspect": 1, "bug": 2, "fixed": 0}
        row = self.one("SELECT status FROM app_nodes WHERE mission_id=? AND key=?", (mission_id, key))
        if row is None:
            return
        # a bug outranks a suspect; "ok" after a discarded suspect, "fixed" after a re-test
        if status in ("ok", "fixed") or rank.get(status, 0) >= rank.get(row["status"], 0):
            self.execute("UPDATE app_nodes SET status=? WHERE mission_id=? AND key=?", (status, mission_id, key))

    def add_edge(self, mission_id: str, edge: dict) -> None:
        self.execute("INSERT OR IGNORE INTO app_edges (mission_id, from_node, to_node, kind) VALUES (?,?,?,?)",
                     (mission_id, edge["from"], edge["to"], edge["kind"]))

    def map(self, mission_id: str) -> dict:
        return {"nodes": self.all("SELECT kind, key, label, status, source, meta FROM app_nodes WHERE mission_id=? "
                                  "ORDER BY id", (mission_id,)),
                "edges": self.all("SELECT from_node AS 'from', to_node AS 'to', kind FROM app_edges WHERE mission_id=? "
                                  "ORDER BY id", (mission_id,))}

    # ------------------------------------------------------------ bugs

    def save_bug(self, mission_id: str, bug: dict) -> str:
        uid = f"{mission_id}-{bug['id']}"
        record = {k: v for k, v in bug.items() if k != "replay"}
        retest = bug.get("retest", {}).get("status")
        self.execute(
            "INSERT INTO bugs (id, mission_id, bug_no, rule, title, severity, status, persona, location, expected, "
            "actual, steps, evidence, reproduced, impact, fix_prompt, explanation, signature, occurrences, created_at, "
            "retest_status, record) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT (id) DO UPDATE SET status=excluded.status, steps=excluded.steps, evidence=excluded.evidence, "
            "reproduced=excluded.reproduced, explanation=excluded.explanation, retest_status=excluded.retest_status, "
            "record=excluded.record",
            (uid, mission_id, bug["id"], bug["rule"], bug["title"], bug["severity"], bug["status"], bug["persona"],
             bug["location"], bug["expected"], bug["actual"], json.dumps(bug["steps"], ensure_ascii=False),
             json.dumps(bug["evidence"], ensure_ascii=False, default=str), bug["reproduced"], bug["impact"],
             bug["fix_prompt"], bug.get("explanation"), bug["signature"], bug.get("occurrences", 1),
             bug.get("found_at", now()), retest, json.dumps(record, ensure_ascii=False, default=str)))
        return uid

    def bugs(self, mission_id: str | None = None, status: str | None = None) -> list[dict]:
        sql, params = "SELECT * FROM bugs WHERE 1=1", []
        if mission_id:
            sql += " AND mission_id=?"
            params.append(mission_id)
        if status:
            sql += " AND (status=? OR retest_status=?)"
            params += [status, status]
        order = "CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END"
        return self.all(sql + f" ORDER BY mission_id DESC, {order}, created_at", tuple(params))

    def project(self, project_id: str) -> dict | None:
        return self.one("SELECT * FROM projects WHERE id=?", (project_id,))

    def save_project(self, path: str, risk: dict) -> str:
        existing = self.one("SELECT id FROM projects WHERE path=?", (path,))
        pid = existing["id"] if existing else "p_" + hashlib.sha1(path.encode()).hexdigest()[:10]
        self.execute("INSERT INTO projects (id, path, connected_at, risk) VALUES (?,?,?,?) ON CONFLICT (path) "
                     "DO UPDATE SET connected_at=excluded.connected_at, risk=excluded.risk",
                     (pid, path, now(), json.dumps(risk)))
        return pid

    def bug(self, uid: str) -> dict | None:
        return self.one("SELECT * FROM bugs WHERE id=?", (uid,))

    def add_retest(self, bug_uid: str, result: dict, started_at: str) -> None:
        self.execute("INSERT INTO retests (bug_id, started_at, finished_at, result, runs, evidence) VALUES (?,?,?,?,?,?)",
                     (bug_uid, started_at, now(), result["status"], json.dumps({"reproduced": result["reproduced"]}),
                      json.dumps({"screenshot": result.get("screenshot"), "error": result.get("error")})))

    def retests(self, bug_uid: str) -> list[dict]:
        return self.all("SELECT * FROM retests WHERE bug_id=? ORDER BY id", (bug_uid,))
