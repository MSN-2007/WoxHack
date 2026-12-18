"""SQLite store for document metadata and pipeline stage runs."""
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from equationatlas.config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS documents (
    doc_id        TEXT PRIMARY KEY,
    domain        TEXT NOT NULL,
    original_name TEXT NOT NULL,
    sha256        TEXT NOT NULL UNIQUE,
    bronze_path   TEXT,
    page_count    INTEGER,
    title         TEXT,
    status        TEXT NOT NULL,
    error         TEXT,
    ingested_at   TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stage_runs (
    run_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_id       TEXT NOT NULL,
    stage        TEXT NOT NULL,
    status       TEXT NOT NULL,
    started_at   TEXT NOT NULL,
    finished_at  TEXT,
    duration_sec REAL,
    error        TEXT
);
"""


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def connect(db_path=None):
    path = Path(db_path or settings.DB_PATH)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db(db_path=None) -> None:
    with connect(db_path) as conn:
        conn.executescript(SCHEMA)


def upsert_document(fields: dict, db_path=None) -> None:
    """Insert or update a document row. Pass the full row each time; ingested_at is kept on update."""
    row = {**fields, "updated_at": now()}
    cols = list(row)
    placeholders = ", ".join("?" for _ in cols)
    updates = ", ".join(f"{c}=excluded.{c}" for c in cols if c not in ("doc_id", "ingested_at"))
    sql = (
        f"INSERT INTO documents ({', '.join(cols)}) VALUES ({placeholders}) "
        f"ON CONFLICT(doc_id) DO UPDATE SET {updates}"
    )
    with connect(db_path) as conn:
        conn.execute(sql, [row[c] for c in cols])


def set_status(doc_id: str, status: str, error=None, db_path=None) -> None:
    with connect(db_path) as conn:
        conn.execute(
            "UPDATE documents SET status=?, error=?, updated_at=? WHERE doc_id=?",
            (status, error, now(), doc_id),
        )


def record_stage(doc_id, stage, status, started, finished, duration, error=None, db_path=None) -> None:
    with connect(db_path) as conn:
        conn.execute(
            "INSERT INTO stage_runs (doc_id, stage, status, started_at, finished_at, duration_sec, error) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (doc_id, stage, status, started, finished, round(duration, 3), error),
        )


@contextmanager
def stage(doc_id: str, name: str):
    """Time a pipeline stage, record it, and mark the document failed if the stage raises."""
    started, t0 = now(), time.perf_counter()
    try:
        yield
    except Exception as exc:
        record_stage(doc_id, name, "failed", started, now(), time.perf_counter() - t0, str(exc))
        set_status(doc_id, f"{name}_failed", error=str(exc))
        raise
    else:
        record_stage(doc_id, name, "ok", started, now(), time.perf_counter() - t0)


def get_document(doc_id: str, db_path=None):
    with connect(db_path) as conn:
        row = conn.execute("SELECT * FROM documents WHERE doc_id=?", (doc_id,)).fetchone()
        return dict(row) if row else None


def get_document_by_hash(sha256: str, db_path=None):
    with connect(db_path) as conn:
        row = conn.execute("SELECT * FROM documents WHERE sha256=?", (sha256,)).fetchone()
        return dict(row) if row else None


def recent_documents(limit: int = 10, db_path=None):
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT doc_id, domain, original_name, page_count, title, status, ingested_at "
            "FROM documents ORDER BY ingested_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def pipeline_stats(db_path=None) -> dict:
    with connect(db_path) as conn:
        by_status = {r["status"]: r["n"] for r in conn.execute(
            "SELECT status, COUNT(*) AS n FROM documents GROUP BY status")}
        by_domain = {r["domain"]: r["n"] for r in conn.execute(
            "SELECT domain, COUNT(*) AS n FROM documents GROUP BY domain")}
        stages = [dict(r) for r in conn.execute(
            "SELECT stage, status, COUNT(*) AS runs, ROUND(AVG(duration_sec), 3) AS avg_sec "
            "FROM stage_runs GROUP BY stage, status")]
    return {"documents_by_status": by_status, "documents_by_domain": by_domain, "stage_runs": stages}
