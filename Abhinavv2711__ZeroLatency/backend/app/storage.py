from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Dict, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "sessions.db")
_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with _lock:
        conn = _conn()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    session_id TEXT PRIMARY KEY,
                    project_name TEXT,
                    idea_summary TEXT,
                    target_url TEXT,
                    api_spec_url TEXT,
                    hardened_score INTEGER,
                    risk_checklist TEXT,
                    rounds TEXT,
                    discovered_routes TEXT,
                    bugs TEXT,
                    created_at TEXT,
                    updated_at TEXT
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_session(session: Dict[str, Any]) -> None:
    init_db()
    with _lock:
        conn = _conn()
        try:
            conn.execute(
                """
                INSERT INTO sessions (
                    session_id, project_name, idea_summary, target_url, api_spec_url,
                    hardened_score, risk_checklist, rounds, discovered_routes, bugs,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session["session_id"],
                    session.get("project_name"),
                    session.get("idea_summary"),
                    session.get("target_url"),
                    session.get("api_spec_url"),
                    int(session.get("hardened_score", 0)),
                    json.dumps(session.get("risk_checklist", [])),
                    json.dumps(session.get("rounds", [])),
                    json.dumps(session.get("discovered_routes", [])),
                    json.dumps(session.get("bugs", [])),
                    session.get("created_at", _now()),
                    session.get("updated_at", _now()),
                ),
            )
            conn.commit()
        finally:
            conn.close()


def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    init_db()
    with _lock:
        conn = _conn()
        try:
            row = conn.execute(
                "SELECT * FROM sessions WHERE session_id = ?", (session_id,)
            ).fetchone()
            if not row:
                return None
            data = dict(row)
            for key in ("risk_checklist", "rounds", "discovered_routes", "bugs"):
                data[key] = json.loads(data.get(key) or "[]")
            return data
        finally:
            conn.close()


def update_session(session_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    init_db()
    current = get_session(session_id)
    if not current:
        return None
    current.update(updates)
    current["updated_at"] = _now()
    with _lock:
        conn = _conn()
        try:
            conn.execute(
                """
                UPDATE sessions SET
                    project_name = ?,
                    idea_summary = ?,
                    target_url = ?,
                    api_spec_url = ?,
                    hardened_score = ?,
                    risk_checklist = ?,
                    rounds = ?,
                    discovered_routes = ?,
                    bugs = ?,
                    updated_at = ?
                WHERE session_id = ?
                """,
                (
                    current.get("project_name"),
                    current.get("idea_summary"),
                    current.get("target_url"),
                    current.get("api_spec_url"),
                    int(current.get("hardened_score", 0)),
                    json.dumps(current.get("risk_checklist", [])),
                    json.dumps(current.get("rounds", [])),
                    json.dumps(current.get("discovered_routes", [])),
                    json.dumps(current.get("bugs", [])),
                    current["updated_at"],
                    session_id,
                ),
            )
            conn.commit()
        finally:
            conn.close()
    return current
