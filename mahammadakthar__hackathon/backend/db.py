"""Database persistence layer: Supabase Service Role with automatic local SQLite fallback."""

from __future__ import annotations

import json
import sqlite3
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from config import get_settings
from demo_data import DEMO_USERS, resolve_user_uuid


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_json(val: Any, default: Any) -> Any:
    if val is None:
        return default
    if isinstance(val, (list, dict)):
        return val
    if isinstance(val, str):
        try:
            return json.loads(val)
        except json.JSONDecodeError:
            return default
    return default


class DatabaseStore:
    """Unified persistence store using Supabase when configured or local SQLite otherwise."""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._lock = threading.RLock()
        self._supabase = None
        self._email_uid_cache: dict[str, str] = {}
        self._local_db_path = Path(__file__).resolve().parent / ".local_preppulse.db"

        if self._settings.has_supabase_admin:
            from supabase import create_client

            self._supabase = create_client(
                self._settings.resolved_supabase_url,
                self._settings.supabase_service_role_key,
            )
        else:
            self._init_sqlite()

    @property
    def is_supabase_live(self) -> bool:
        return self._supabase is not None

    def _sqlite_conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._local_db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _init_sqlite(self) -> None:
        with self._lock, self._sqlite_conn() as conn:
            conn.executescript(
                """
                create table if not exists profiles (
                  id text primary key,
                  full_name text not null,
                  target_role text default 'Software Engineer Intern',
                  created_at text
                );
                create table if not exists resumes (
                  id text primary key,
                  user_id text not null,
                  file_name text not null,
                  storage_path text,
                  raw_text text not null,
                  extracted_projects text default '[]',
                  extracted_skills text default '[]',
                  created_at text
                );
                create table if not exists interview_sessions (
                  id text primary key,
                  user_id text not null,
                  resume_id text,
                  target_role text not null,
                  jd_text text not null,
                  round_type text not null,
                  scope text not null default 'combined',
                  ats_score integer not null default 0,
                  matched_keywords text default '[]',
                  missing_keywords text default '[]',
                  topic_queue text default '[]',
                  status text not null default 'planned',
                  peak_difficulty integer default 2,
                  overall_score integer,
                  verdict text,
                  rubric_scores text default '{}',
                  critiques text default '[]',
                  created_at text,
                  completed_at text
                );
                create table if not exists interview_turns (
                  id text primary key,
                  session_id text not null,
                  turn_index integer not null,
                  topic_title text not null,
                  ai_question text not null,
                  candidate_answer text not null,
                  answer_quality text,
                  router_action text,
                  router_reason text,
                  difficulty_level integer not null default 2,
                  probe_count integer not null default 0,
                  created_at text
                );
                create table if not exists candidate_memory (
                  id text primary key,
                  user_id text not null,
                  skill_or_topic text not null,
                  mastery_score integer not null default 50,
                  times_tested integer not null default 1,
                  is_recurring_gap integer not null default 0,
                  last_feedback text,
                  updated_at text,
                  unique (user_id, skill_or_topic)
                );
                create table if not exists prep_tasks (
                  id text primary key,
                  user_id text not null,
                  session_id text,
                  priority text not null,
                  title text not null,
                  description text not null,
                  is_completed integer not null default 0,
                  created_at text
                );
                """
            )

    def resolve_and_seed_user(self, raw_user_id: str) -> tuple[str, dict | None]:
        """Ensure the user profile exists and seed demo history on first access."""
        default_uuid, demo = resolve_user_uuid(raw_user_id)
        if self._supabase is None:
            self._ensure_sqlite_profile_and_seed(default_uuid, demo)
            return default_uuid, demo

        # Live Supabase mode
        uid = default_uuid
        if demo is not None:
            email = demo["email"]
            if email in self._email_uid_cache:
                uid = self._email_uid_cache[email]
            else:
                uid = self._get_or_create_supabase_demo_auth_user(demo)
                self._email_uid_cache[email] = uid

        self._ensure_supabase_profile_and_seed(uid, demo)
        return uid, demo

    def _get_or_create_supabase_demo_auth_user(self, demo: dict) -> str:
        email = demo["email"]
        try:
            users_resp = self._supabase.auth.admin.list_users(page=1, per_page=200)
            users = getattr(users_resp, "users", users_resp) or []
            for u in users:
                if getattr(u, "email", None) == email:
                    return str(u.id)
        except Exception:
            pass

        try:
            created = self._supabase.auth.admin.create_user(
                {
                    "email": email,
                    "password": f"PrepPulseDemo!{demo['slug']}2026",
                    "email_confirm": True,
                    "user_metadata": {"full_name": demo["full_name"]},
                }
            )
            user_obj = getattr(created, "user", created)
            if user_obj and getattr(user_obj, "id", None):
                return str(user_obj.id)
        except Exception:
            # Retry lookup in case of concurrent creation
            users_resp = self._supabase.auth.admin.list_users(page=1, per_page=200)
            users = getattr(users_resp, "users", users_resp) or []
            for u in users:
                if getattr(u, "email", None) == email:
                    return str(u.id)
        return demo["uuid"]

    def _ensure_supabase_profile_and_seed(self, uid: str, demo: dict | None) -> None:
        prof = self._supabase.table("profiles").select("id").eq("id", uid).execute()
        if not prof.data:
            full_name = demo["full_name"] if demo else "Interview Candidate"
            target_role = demo["target_role"] if demo else "Software Engineer Intern"
            self._supabase.table("profiles").upsert(
                {"id": uid, "full_name": full_name, "target_role": target_role}
            ).execute()

        if demo is None:
            return

        existing = (
            self._supabase.table("interview_sessions")
            .select("id")
            .eq("user_id", uid)
            .limit(1)
            .execute()
        )
        if existing.data:
            return

        # Seed demo sessions, candidate_memory, and prep_tasks once
        for s in demo["seed_sessions"]:
            self._supabase.table("interview_sessions").insert(
                {
                    "user_id": uid,
                    "target_role": s["target_role"],
                    "jd_text": demo["jd_text"],
                    "round_type": s["round_type"],
                    "scope": "combined",
                    "ats_score": s["ats_score"],
                    "matched_keywords": ["Python", "FastAPI"],
                    "missing_keywords": ["Docker", "CI/CD"],
                    "topic_queue": [],
                    "status": "completed",
                    "peak_difficulty": s["peak_difficulty"],
                    "overall_score": s["overall_score"],
                    "verdict": s["verdict"],
                    "rubric_scores": {
                        "technical_depth": s["overall_score"],
                        "jd_alignment": max(55, s["overall_score"] - 4),
                        "problem_solving": min(95, s["overall_score"] + 2),
                        "communication": min(95, s["overall_score"] + 3),
                        "system_tradeoffs": max(55, s["overall_score"] - 2),
                    },
                    "critiques": [
                        {
                            "topic": "Resume Project Deep-Dive",
                            "quote": "Added caching to speed up catalog queries and lowered database load.",
                            "status": "Vague" if s["overall_score"] < 75 else "Strong",
                            "feedback": "Good architectural direction; include p95 latency and eviction policy details.",
                            "stronger_framing": "Implemented Redis cache-aside with a 5-minute TTL, cutting p95 latency from 380ms to 28ms.",
                        }
                    ],
                    "created_at": s["date"],
                    "completed_at": s["date"],
                }
            ).execute()

        for m in demo["seed_memory"]:
            self._supabase.table("candidate_memory").upsert(
                {"user_id": uid, **m, "updated_at": _now_iso()},
                on_conflict="user_id,skill_or_topic",
            ).execute()

        for t in demo["seed_prep_tasks"]:
            self._supabase.table("prep_tasks").insert({"user_id": uid, **t}).execute()

    def _ensure_sqlite_profile_and_seed(self, uid: str, demo: dict | None) -> None:
        with self._lock, self._sqlite_conn() as conn:
            row = conn.execute("select id from profiles where id = ?", (uid,)).fetchone()
            if not row:
                full_name = demo["full_name"] if demo else "Interview Candidate"
                target_role = demo["target_role"] if demo else "Software Engineer Intern"
                conn.execute(
                    "insert into profiles (id, full_name, target_role, created_at) values (?, ?, ?, ?)",
                    (uid, full_name, target_role, _now_iso()),
                )

            if demo is None:
                return

            has_sess = conn.execute(
                "select id from interview_sessions where user_id = ? limit 1", (uid,)
            ).fetchone()
            if has_sess:
                return

            for s in demo["seed_sessions"]:
                sid = str(uuid.uuid4())
                critiques = [
                    {
                        "topic": "Resume Project Deep-Dive",
                        "quote": "Added caching to speed up catalog queries and lowered database load.",
                        "status": "Vague" if s["overall_score"] < 75 else "Strong",
                        "feedback": "Good architectural direction; include p95 latency and eviction policy details.",
                        "stronger_framing": "Implemented Redis cache-aside with a 5-minute TTL, cutting p95 latency from 380ms to 28ms.",
                    }
                ]
                rubric = {
                    "technical_depth": s["overall_score"],
                    "jd_alignment": max(55, s["overall_score"] - 4),
                    "problem_solving": min(95, s["overall_score"] + 2),
                    "communication": min(95, s["overall_score"] + 3),
                    "system_tradeoffs": max(55, s["overall_score"] - 2),
                }
                conn.execute(
                    """
                    insert into interview_sessions (
                      id, user_id, target_role, jd_text, round_type, scope, ats_score,
                      matched_keywords, missing_keywords, topic_queue, status,
                      peak_difficulty, overall_score, verdict, rubric_scores, critiques,
                      created_at, completed_at
                    ) values (?, ?, ?, ?, ?, 'combined', ?, ?, ?, '[]', 'completed', ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        sid,
                        uid,
                        s["target_role"],
                        demo["jd_text"],
                        s["round_type"],
                        s["ats_score"],
                        json.dumps(["Python", "FastAPI"]),
                        json.dumps(["Docker", "CI/CD"]),
                        s["peak_difficulty"],
                        s["overall_score"],
                        s["verdict"],
                        json.dumps(rubric),
                        json.dumps(critiques),
                        s["date"],
                        s["date"],
                    ),
                )

            for m in demo["seed_memory"]:
                conn.execute(
                    """
                    insert or replace into candidate_memory (
                      id, user_id, skill_or_topic, mastery_score, times_tested,
                      is_recurring_gap, last_feedback, updated_at
                    ) values (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        uid,
                        m["skill_or_topic"],
                        m["mastery_score"],
                        m["times_tested"],
                        1 if m["is_recurring_gap"] else 0,
                        m["last_feedback"],
                        _now_iso(),
                    ),
                )

            for t in demo["seed_prep_tasks"]:
                conn.execute(
                    """
                    insert into prep_tasks (id, user_id, priority, title, description, is_completed, created_at)
                    values (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        uid,
                        t["priority"],
                        t["title"],
                        t["description"],
                        1 if t["is_completed"] else 0,
                        _now_iso(),
                    ),
                )

    def get_candidate_memory(self, user_id: str) -> list[dict]:
        if self._supabase is not None:
            res = (
                self._supabase.table("candidate_memory")
                .select("*")
                .eq("user_id", user_id)
                .order("mastery_score", desc=False)
                .execute()
            )
            return res.data or []
        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from candidate_memory where user_id = ? order by mastery_score asc",
                (user_id,),
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["is_recurring_gap"] = bool(d["is_recurring_gap"])
                out.append(d)
            return out

    def save_resume(
        self,
        user_id: str,
        file_name: str,
        raw_text: str,
        extracted_projects: list[dict],
        extracted_skills: list[str],
        pdf_bytes: bytes | None = None,
    ) -> str:
        storage_path: str | None = None
        if self._supabase is not None:
            if pdf_bytes:
                safe_name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in file_name)
                storage_path = f"{user_id}/{int(time.time())}_{safe_name}"
                try:
                    self._supabase.storage.from_("resumes").upload(
                        path=storage_path,
                        file=pdf_bytes,
                        file_options={"content-type": "application/pdf", "upsert": "true"},
                    )
                except Exception:
                    storage_path = None
            res = (
                self._supabase.table("resumes")
                .insert(
                    {
                        "user_id": user_id,
                        "file_name": file_name,
                        "storage_path": storage_path,
                        "raw_text": raw_text,
                        "extracted_projects": extracted_projects,
                        "extracted_skills": extracted_skills,
                    }
                )
                .execute()
            )
            return res.data[0]["id"]

        resume_id = str(uuid.uuid4())
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into resumes (id, user_id, file_name, storage_path, raw_text, extracted_projects, extracted_skills, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    resume_id,
                    user_id,
                    file_name,
                    storage_path,
                    raw_text,
                    json.dumps(extracted_projects),
                    json.dumps(extracted_skills),
                    _now_iso(),
                ),
            )
        return resume_id

    def create_session(self, payload: dict) -> dict:
        if self._supabase is not None:
            res = self._supabase.table("interview_sessions").insert(payload).execute()
            return res.data[0]

        sid = str(uuid.uuid4())
        now = _now_iso()
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into interview_sessions (
                  id, user_id, resume_id, target_role, jd_text, round_type, scope,
                  ats_score, matched_keywords, missing_keywords, topic_queue,
                  status, peak_difficulty, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sid,
                    payload["user_id"],
                    payload.get("resume_id"),
                    payload["target_role"],
                    payload["jd_text"],
                    payload["round_type"],
                    payload.get("scope", "combined"),
                    payload.get("ats_score", 0),
                    json.dumps(payload.get("matched_keywords", [])),
                    json.dumps(payload.get("missing_keywords", [])),
                    json.dumps(payload.get("topic_queue", [])),
                    payload.get("status", "planned"),
                    payload.get("peak_difficulty", 2),
                    now,
                ),
            )
        return self.get_session(sid) or {"id": sid, **payload}

    def get_session(self, session_id: str) -> dict | None:
        if self._supabase is not None:
            res = (
                self._supabase.table("interview_sessions")
                .select("*")
                .eq("id", session_id)
                .limit(1)
                .execute()
            )
            if not res.data:
                return None
            sess = res.data[0]
            turns = self.get_turns(session_id)
            tasks_res = (
                self._supabase.table("prep_tasks")
                .select("*")
                .eq("session_id", session_id)
                .order("created_at", desc=False)
                .execute()
            )
            resume_text = ""
            if sess.get("resume_id"):
                r_res = (
                    self._supabase.table("resumes")
                    .select("raw_text, extracted_projects")
                    .eq("id", sess["resume_id"])
                    .limit(1)
                    .execute()
                )
                if r_res.data:
                    resume_text = r_res.data[0].get("raw_text", "")
                    sess["extracted_projects"] = r_res.data[0].get("extracted_projects", [])
            sess["turns"] = turns
            sess["prep_tasks"] = tasks_res.data or []
            sess["resume_text"] = resume_text
            return sess

        with self._lock, self._sqlite_conn() as conn:
            row = conn.execute(
                "select * from interview_sessions where id = ?", (session_id,)
            ).fetchone()
            if not row:
                return None
            sess = dict(row)
            sess["matched_keywords"] = _parse_json(sess.get("matched_keywords"), [])
            sess["missing_keywords"] = _parse_json(sess.get("missing_keywords"), [])
            sess["topic_queue"] = _parse_json(sess.get("topic_queue"), [])
            sess["rubric_scores"] = _parse_json(sess.get("rubric_scores"), {})
            sess["critiques"] = _parse_json(sess.get("critiques"), [])
            sess["turns"] = self.get_turns(session_id)
            t_rows = conn.execute(
                "select * from prep_tasks where session_id = ? order by created_at asc",
                (session_id,),
            ).fetchall()
            sess["prep_tasks"] = [
                {**dict(tr), "is_completed": bool(tr["is_completed"])} for tr in t_rows
            ]
            resume_text = ""
            extracted_projects: list = []
            if sess.get("resume_id"):
                r_row = conn.execute(
                    "select raw_text, extracted_projects from resumes where id = ?",
                    (sess["resume_id"],),
                ).fetchone()
                if r_row:
                    resume_text = r_row["raw_text"]
                    extracted_projects = _parse_json(r_row["extracted_projects"], [])
            sess["resume_text"] = resume_text
            sess["extracted_projects"] = extracted_projects
            return sess

    def update_session(self, session_id: str, fields: dict) -> dict | None:
        if self._supabase is not None:
            res = (
                self._supabase.table("interview_sessions")
                .update(fields)
                .eq("id", session_id)
                .execute()
            )
            return res.data[0] if res.data else None

        json_cols = {
            "matched_keywords",
            "missing_keywords",
            "topic_queue",
            "rubric_scores",
            "critiques",
        }
        assignments = []
        values = []
        for k, v in fields.items():
            assignments.append(f"{k} = ?")
            values.append(json.dumps(v) if k in json_cols else v)
        values.append(session_id)
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                f"update interview_sessions set {', '.join(assignments)} where id = ?",
                values,
            )
        return self.get_session(session_id)

    def get_turns(self, session_id: str) -> list[dict]:
        if self._supabase is not None:
            res = (
                self._supabase.table("interview_turns")
                .select("*")
                .eq("session_id", session_id)
                .order("turn_index", desc=False)
                .execute()
            )
            return res.data or []
        with self._lock, self._sqlite_conn() as conn:
            rows = conn.execute(
                "select * from interview_turns where session_id = ? order by turn_index asc",
                (session_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def add_turn(self, turn_payload: dict) -> dict:
        sid = turn_payload["session_id"]
        diff = int(turn_payload.get("difficulty_level", 2))
        if self._supabase is not None:
            res = self._supabase.table("interview_turns").insert(turn_payload).execute()
            sess = (
                self._supabase.table("interview_sessions")
                .select("peak_difficulty")
                .eq("id", sid)
                .limit(1)
                .execute()
            )
            if sess.data and diff > int(sess.data[0].get("peak_difficulty") or 2):
                self._supabase.table("interview_sessions").update(
                    {"peak_difficulty": diff}
                ).eq("id", sid).execute()
            return res.data[0]

        tid = str(uuid.uuid4())
        now = _now_iso()
        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                """
                insert into interview_turns (
                  id, session_id, turn_index, topic_title, ai_question, candidate_answer,
                  answer_quality, router_action, router_reason, difficulty_level, probe_count, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    tid,
                    sid,
                    turn_payload["turn_index"],
                    turn_payload["topic_title"],
                    turn_payload["ai_question"],
                    turn_payload["candidate_answer"],
                    turn_payload.get("answer_quality"),
                    turn_payload.get("router_action"),
                    turn_payload.get("router_reason"),
                    diff,
                    int(turn_payload.get("probe_count", 0)),
                    now,
                ),
            )
            row = conn.execute(
                "select peak_difficulty from interview_sessions where id = ?", (sid,)
            ).fetchone()
            if row and diff > int(row["peak_difficulty"] or 2):
                conn.execute(
                    "update interview_sessions set peak_difficulty = ? where id = ?",
                    (diff, sid),
                )
        return {"id": tid, **turn_payload, "created_at": now}

    def upsert_candidate_memory(self, user_id: str, updates: list[dict]) -> None:
        if not updates:
            return
        existing = {m["skill_or_topic"].lower(): m for m in self.get_candidate_memory(user_id)}
        now = _now_iso()

        if self._supabase is not None:
            for item in updates:
                topic = item["skill_or_topic"].strip()
                prev = existing.get(topic.lower())
                times_tested = (int(prev["times_tested"]) + 1) if prev else 1
                self._supabase.table("candidate_memory").upsert(
                    {
                        "user_id": user_id,
                        "skill_or_topic": topic,
                        "mastery_score": max(0, min(100, int(item.get("mastery_score", 50)))),
                        "times_tested": times_tested,
                        "is_recurring_gap": bool(item.get("is_recurring_gap", False)),
                        "last_feedback": item.get("last_feedback", ""),
                        "updated_at": now,
                    },
                    on_conflict="user_id,skill_or_topic",
                ).execute()
            return

        with self._lock, self._sqlite_conn() as conn:
            for item in updates:
                topic = item["skill_or_topic"].strip()
                prev = existing.get(topic.lower())
                times_tested = (int(prev["times_tested"]) + 1) if prev else 1
                row_id = prev["id"] if prev else str(uuid.uuid4())
                conn.execute(
                    """
                    insert or replace into candidate_memory (
                      id, user_id, skill_or_topic, mastery_score, times_tested,
                      is_recurring_gap, last_feedback, updated_at
                    ) values (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        user_id,
                        topic,
                        max(0, min(100, int(item.get("mastery_score", 50)))),
                        times_tested,
                        1 if item.get("is_recurring_gap", False) else 0,
                        item.get("last_feedback", ""),
                        now,
                    ),
                )

    def insert_prep_tasks(self, user_id: str, session_id: str, tasks: list[dict]) -> list[dict]:
        inserted = []
        now = _now_iso()
        if self._supabase is not None:
            # Avoid duplicate prep tasks if /api/report is called twice on the same session
            self._supabase.table("prep_tasks").delete().eq("session_id", session_id).execute()
            for t in tasks:
                prio = t.get("priority", "Medium")
                if prio not in ("High", "Medium", "Low"):
                    prio = "Medium"
                res = (
                    self._supabase.table("prep_tasks")
                    .insert(
                        {
                            "user_id": user_id,
                            "session_id": session_id,
                            "priority": prio,
                            "title": t["title"],
                            "description": t["description"],
                            "is_completed": False,
                        }
                    )
                    .execute()
                )
                inserted.extend(res.data or [])
            return inserted

        with self._lock, self._sqlite_conn() as conn:
            conn.execute("delete from prep_tasks where session_id = ?", (session_id,))
            for t in tasks:
                tid = str(uuid.uuid4())
                prio = t.get("priority", "Medium")
                if prio not in ("High", "Medium", "Low"):
                    prio = "Medium"
                conn.execute(
                    """
                    insert into prep_tasks (id, user_id, session_id, priority, title, description, is_completed, created_at)
                    values (?, ?, ?, ?, ?, ?, 0, ?)
                    """,
                    (tid, user_id, session_id, prio, t["title"], t["description"], now),
                )
                inserted.append(
                    {
                        "id": tid,
                        "user_id": user_id,
                        "session_id": session_id,
                        "priority": prio,
                        "title": t["title"],
                        "description": t["description"],
                        "is_completed": False,
                        "created_at": now,
                    }
                )
        return inserted

    def toggle_prep_task(self, task_id: str, is_completed: bool) -> dict | None:
        if self._supabase is not None:
            res = (
                self._supabase.table("prep_tasks")
                .update({"is_completed": is_completed})
                .eq("id", task_id)
                .execute()
            )
            return res.data[0] if res.data else None

        with self._lock, self._sqlite_conn() as conn:
            conn.execute(
                "update prep_tasks set is_completed = ? where id = ?",
                (1 if is_completed else 0, task_id),
            )
            row = conn.execute("select * from prep_tasks where id = ?", (task_id,)).fetchone()
            if not row:
                return None
            return {**dict(row), "is_completed": bool(row["is_completed"])}

    def get_dashboard(self, raw_user_id: str) -> dict:
        uid, demo = self.resolve_and_seed_user(raw_user_id)
        if self._supabase is not None:
            prof_res = self._supabase.table("profiles").select("*").eq("id", uid).limit(1).execute()
            profile = prof_res.data[0] if prof_res.data else {
                "id": uid,
                "full_name": demo["full_name"] if demo else "Candidate",
                "target_role": demo["target_role"] if demo else "Software Engineer Intern",
            }
            sess_res = (
                self._supabase.table("interview_sessions")
                .select("*")
                .eq("user_id", uid)
                .order("created_at", desc=False)
                .execute()
            )
            sessions = sess_res.data or []
            tasks_res = (
                self._supabase.table("prep_tasks")
                .select("*")
                .eq("user_id", uid)
                .order("created_at", desc=True)
                .execute()
            )
            prep_tasks = tasks_res.data or []
        else:
            with self._lock, self._sqlite_conn() as conn:
                p_row = conn.execute("select * from profiles where id = ?", (uid,)).fetchone()
                profile = dict(p_row) if p_row else {
                    "id": uid,
                    "full_name": demo["full_name"] if demo else "Candidate",
                    "target_role": demo["target_role"] if demo else "Software Engineer Intern",
                }
                s_rows = conn.execute(
                    "select * from interview_sessions where user_id = ? order by created_at asc",
                    (uid,),
                ).fetchall()
                sessions = []
                for sr in s_rows:
                    sd = dict(sr)
                    sd["matched_keywords"] = _parse_json(sd.get("matched_keywords"), [])
                    sd["missing_keywords"] = _parse_json(sd.get("missing_keywords"), [])
                    sessions.append(sd)
                t_rows = conn.execute(
                    "select * from prep_tasks where user_id = ? order by created_at desc",
                    (uid,),
                ).fetchall()
                prep_tasks = [{**dict(tr), "is_completed": bool(tr["is_completed"])} for tr in t_rows]

        memory = self.get_candidate_memory(uid)
        completed = [s for s in sessions if s.get("status") == "completed" and s.get("overall_score") is not None]
        scores = [int(s["overall_score"]) for s in completed]
        readiness_score = scores[-1] if scores else 0
        score_delta = (scores[-1] - scores[-2]) if len(scores) >= 2 else 0
        peak_difficulty = max((int(s.get("peak_difficulty") or 2) for s in completed), default=2)

        recurring = [m for m in memory if m.get("is_recurring_gap")]
        top_gap = (
            recurring[0]["skill_or_topic"]
            if recurring
            else (memory[0]["skill_or_topic"] if memory else "None detected")
        )

        progression = []
        for s in completed:
            dt = str(s.get("completed_at") or s.get("created_at") or "")
            label = dt[:10] if len(dt) >= 10 else "Session"
            progression.append(
                {
                    "session_id": s["id"],
                    "date": label,
                    "score": int(s["overall_score"]),
                    "role": s["target_role"],
                }
            )

        recent_sessions = []
        for s in reversed(completed):
            dt = str(s.get("completed_at") or s.get("created_at") or "")
            recent_sessions.append(
                {
                    "id": s["id"],
                    "date": dt[:10] if len(dt) >= 10 else "Today",
                    "target_role": s["target_role"],
                    "round_type": s["round_type"],
                    "ats_score": int(s.get("ats_score") or 0),
                    "peak_difficulty": int(s.get("peak_difficulty") or 2),
                    "overall_score": int(s["overall_score"]),
                    "verdict": s.get("verdict") or "Lean Hire",
                }
            )

        return {
            "user_id": uid,
            "profile": profile,
            "storage_mode": "supabase" if self.is_supabase_live else "local_sqlite",
            "kpis": {
                "readiness_score": readiness_score,
                "score_delta": score_delta,
                "completed_sessions": len(completed),
                "peak_difficulty": peak_difficulty,
                "top_recurring_gap": top_gap,
                "last_active": recent_sessions[0]["date"] if recent_sessions else "Today",
            },
            "score_progression": progression,
            "recent_sessions": recent_sessions,
            "skill_readiness": memory,
            "prep_tasks": prep_tasks[:8],
        }


_db_instance: DatabaseStore | None = None


def get_db() -> DatabaseStore:
    global _db_instance
    if _db_instance is None:
        _db_instance = DatabaseStore()
    return _db_instance
