from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from backend.app.config import DEFAULT_DB_PATH
from backend.app.models import Flaw, Session, ToolCallRecord


class LedgerDB:
    """SQLite persistence for sessions, flaw ledger entries, explicit tool_calls trace, and search cache."""

    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH) -> None:
        self.db_path = str(db_path)
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._memory_conn: sqlite3.Connection | None = (
            sqlite3.connect(":memory:", check_same_thread=False)
            if self.db_path == ":memory:"
            else None
        )
        self.init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        if self._memory_conn is not None:
            self._memory_conn.row_factory = sqlite3.Row
            yield self._memory_conn
            self._memory_conn.commit()
            return

        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    id TEXT PRIMARY KEY,
                    idea_type TEXT NOT NULL,
                    status TEXT NOT NULL,
                    round INTEGER NOT NULL,
                    break_score REAL NOT NULL,
                    llm_calls_used INTEGER NOT NULL,
                    state_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS flaws (
                    id TEXT NOT NULL,
                    session_id TEXT NOT NULL,
                    critique_id TEXT NOT NULL,
                    attacked_claim_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    likelihood REAL NOT NULL,
                    risk_score REAL NOT NULL,
                    round_found INTEGER NOT NULL,
                    round_resolved INTEGER,
                    patch_text TEXT,
                    replay_history_json TEXT NOT NULL,
                    PRIMARY KEY (session_id, id)
                );

                CREATE TABLE IF NOT EXISTS tool_calls (
                    call_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    agent TEXT NOT NULL,
                    round INTEGER NOT NULL,
                    tool_name TEXT NOT NULL,
                    is_calculator INTEGER NOT NULL,
                    args_json TEXT NOT NULL,
                    result_json TEXT NOT NULL,
                    timestamp TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_tool_calls_session
                    ON tool_calls (session_id, round);

                CREATE INDEX IF NOT EXISTS idx_tool_calls_calc
                    ON tool_calls (session_id, is_calculator);

                CREATE TABLE IF NOT EXISTS search_cache (
                    query_hash TEXT PRIMARY KEY,
                    provider TEXT NOT NULL,
                    query TEXT NOT NULL,
                    results_json TEXT NOT NULL,
                    fetched_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL
                );
                """
            )

    def save_session(self, session: Session) -> None:
        validated = session.check_invariants()
        now_iso = datetime.now(timezone.utc).isoformat()
        state_json = validated.model_dump_json()

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO sessions (
                    id, idea_type, status, round, break_score, llm_calls_used,
                    state_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    idea_type = excluded.idea_type,
                    status = excluded.status,
                    round = excluded.round,
                    break_score = excluded.break_score,
                    llm_calls_used = excluded.llm_calls_used,
                    state_json = excluded.state_json,
                    updated_at = excluded.updated_at
                """,
                (
                    validated.id,
                    validated.idea_type.value,
                    validated.status.value,
                    validated.round,
                    validated.break_score,
                    validated.llm_calls_used,
                    state_json,
                    validated.created_at.isoformat(),
                    now_iso,
                ),
            )

            conn.execute("DELETE FROM flaws WHERE session_id = ?", (validated.id,))
            for flaw in validated.flaws:
                conn.execute(
                    """
                    INSERT INTO flaws (
                        id, session_id, critique_id, attacked_claim_id, status,
                        severity, likelihood, risk_score, round_found,
                        round_resolved, patch_text, replay_history_json
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        flaw.id,
                        validated.id,
                        flaw.critique_id,
                        flaw.attacked_claim_id,
                        flaw.status.value,
                        flaw.severity.value,
                        flaw.likelihood,
                        flaw.risk_score,
                        flaw.round_found,
                        flaw.round_resolved,
                        flaw.patch_text,
                        json.dumps([r.model_dump(mode="json") for r in flaw.replay_history]),
                    ),
                )

            for tc in validated.tool_calls:
                self._upsert_tool_call(conn, tc, default_session_id=validated.id)

    def _upsert_tool_call(
        self,
        conn: sqlite3.Connection,
        record: ToolCallRecord,
        *,
        default_session_id: str = "",
    ) -> None:
        session_id = record.session_id or default_session_id
        conn.execute(
            """
            INSERT INTO tool_calls (
                call_id, session_id, agent, round, tool_name,
                is_calculator, args_json, result_json, timestamp
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(call_id) DO UPDATE SET
                session_id = excluded.session_id,
                agent = excluded.agent,
                round = excluded.round,
                tool_name = excluded.tool_name,
                is_calculator = excluded.is_calculator,
                args_json = excluded.args_json,
                result_json = excluded.result_json,
                timestamp = excluded.timestamp
            """,
            (
                record.call_id,
                session_id,
                record.agent,
                record.round,
                record.tool_name,
                1 if record.is_calculator else 0,
                json.dumps(record.arguments, default=str),
                json.dumps(record.result, default=str),
                record.timestamp.isoformat(),
            ),
        )

    def log_tool_call(self, record: ToolCallRecord) -> None:
        with self._connect() as conn:
            self._upsert_tool_call(conn, record)

    def load_session(self, session_id: str) -> Session | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT state_json FROM sessions WHERE id = ?", (session_id,)
            ).fetchone()
        if row is None:
            return None
        return Session.model_validate_json(row["state_json"])

    def list_tool_calls(
        self, session_id: str, *, calculators_only: bool = False
    ) -> list[ToolCallRecord]:
        sql = """
            SELECT call_id, session_id, agent, round, tool_name,
                   is_calculator, args_json, result_json, timestamp
            FROM tool_calls
            WHERE session_id = ?
        """
        params: list[Any] = [session_id]
        if calculators_only:
            sql += " AND is_calculator = 1"
        sql += " ORDER BY timestamp ASC"

        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()

        return [
            ToolCallRecord(
                call_id=row["call_id"],
                session_id=row["session_id"],
                agent=row["agent"],
                round=row["round"],
                tool_name=row["tool_name"],
                is_calculator=bool(row["is_calculator"]),
                arguments=json.loads(row["args_json"]),
                result=json.loads(row["result_json"]),
                timestamp=datetime.fromisoformat(row["timestamp"]),
            )
            for row in rows
        ]

    def list_flaws(self, session_id: str) -> list[Flaw]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, critique_id, attacked_claim_id, status, severity,
                       likelihood, risk_score, round_found, round_resolved,
                       patch_text, replay_history_json
                FROM flaws
                WHERE session_id = ?
                ORDER BY round_found ASC, risk_score DESC
                """,
                (session_id,),
            ).fetchall()

        return [
            Flaw.model_validate(
                {
                    "id": row["id"],
                    "critique_id": row["critique_id"],
                    "attacked_claim_id": row["attacked_claim_id"],
                    "status": row["status"],
                    "severity": row["severity"],
                    "likelihood": row["likelihood"],
                    "risk_score": row["risk_score"],
                    "round_found": row["round_found"],
                    "round_resolved": row["round_resolved"],
                    "patch_text": row["patch_text"],
                    "replay_history": json.loads(row["replay_history_json"]),
                }
            )
            for row in rows
        ]

    def get_cached_search(self, query_hash: str) -> list[dict[str, Any]] | None:
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT results_json, expires_at
                FROM search_cache
                WHERE query_hash = ?
                """,
                (query_hash,),
            ).fetchone()
        if row is None or row["expires_at"] < now_iso:
            return None
        return json.loads(row["results_json"])

    def set_cached_search(
        self,
        *,
        query_hash: str,
        provider: str,
        query: str,
        results: list[dict[str, Any]],
        ttl_seconds: int = 86400,
    ) -> None:
        now = datetime.now(timezone.utc)
        expires = datetime.fromtimestamp(now.timestamp() + ttl_seconds, tz=timezone.utc)
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO search_cache (
                    query_hash, provider, query, results_json, fetched_at, expires_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(query_hash) DO UPDATE SET
                    provider = excluded.provider,
                    query = excluded.query,
                    results_json = excluded.results_json,
                    fetched_at = excluded.fetched_at,
                    expires_at = excluded.expires_at
                """,
                (
                    query_hash,
                    provider,
                    query,
                    json.dumps(results),
                    now.isoformat(),
                    expires.isoformat(),
                ),
            )
