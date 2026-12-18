
import os
import sqlite3
import hashlib
from datetime import datetime, timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "ecopulse.db")
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")

os.makedirs(UPLOAD_DIR, exist_ok=True)

STATUSES = [
    "Reported",
    "Analysed",
    "Prioritised",
    "Under Investigation",
    "Action Taken",
    "Resolved",
    "Monitoring"
]

VERIFICATION_STATUSES = [
    "Pending Review",
    "Reviewed",
    "Verified",
    "Flagged"
]


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL,
                description TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                image_path TEXT,
                image_hash TEXT,
                verification_status TEXT DEFAULT 'Pending Review',
                status TEXT DEFAULT 'Reported',
                reporter_id TEXT
            )
        """)

        count = conn.execute(
            "SELECT COUNT(*) FROM reports"
        ).fetchone()[0]

        if count == 0:
            now = datetime.now()

            samples = [
                (now, "Water pollution", "High",
                 "Unusual water colour reported near the lake.",
                 17.3850, 78.4867),

                (now, "Water pollution", "Medium",
                 "Unusual smell reported near the water.",
                 17.3860, 78.4875),

                (now, "Illegal dumping", "High",
                 "Waste bags reported beside the road.",
                 17.3842, 78.4858),

                (now - timedelta(days=1), "Illegal dumping",
                 "Medium", "Mixed waste near an open plot.",
                 17.4400, 78.3800),

                (now - timedelta(days=2), "Air pollution",
                 "Low", "Hazy air reported in the neighbourhood.",
                 17.4200, 78.4500),

                (now - timedelta(days=1), "Deforestation",
                 "Critical", "Several trees reportedly removed.",
                 17.4600, 78.4100)
            ]

            conn.executemany("""
                INSERT INTO reports
                (created_at, category, severity, description,
                 latitude, longitude, status)
                VALUES (?, ?, ?, ?, ?, ?, 'Reported')
            """, [
                (x[0].isoformat(timespec="seconds"), *x[1:])
                for x in samples
            ])


def add_report(
    category,
    severity,
    description,
    latitude,
    longitude,
    image_bytes=None,
    image_name=None,
    reporter_id=None
):
    image_path = None
    image_hash = None
    duplicate_id = None

    if image_bytes:
        image_hash = hashlib.sha256(
            image_bytes
        ).hexdigest()

        with get_connection() as conn:
            duplicate = conn.execute("""
                SELECT id FROM reports
                WHERE image_hash = ?
            """, (image_hash,)).fetchone()

        if duplicate:
            duplicate_id = duplicate["id"]

        safe_name = os.path.basename(
            image_name or "evidence"
        )

        image_path = os.path.join(
            UPLOAD_DIR,
            image_hash[:16] + "_" + safe_name
        )

        if not os.path.exists(image_path):
            with open(image_path, "wb") as f:
                f.write(image_bytes)

    with get_connection() as conn:
        cursor = conn.execute("""
            INSERT INTO reports (
                created_at, category, severity, description,
                latitude, longitude, image_path, image_hash,
                verification_status, status, reporter_id
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            datetime.now().isoformat(timespec="seconds"),
            category,
            severity,
            description,
            float(latitude),
            float(longitude),
            image_path,
            image_hash,
            "Pending Review",
            "Reported",
            reporter_id
        ))

        return {
            "report_id": cursor.lastrowid,
            "duplicate_of": duplicate_id
        }


def get_reports():
    with get_connection() as conn:
        rows = conn.execute("""
            SELECT * FROM reports
            ORDER BY created_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


def update_status(report_id, new_status):
    if new_status not in STATUSES:
        raise ValueError("Invalid incident status")

    with get_connection() as conn:
        conn.execute("""
            UPDATE reports
            SET status = ?
            WHERE id = ?
        """, (new_status, int(report_id)))


def update_verification(report_id, verification_status):
    if verification_status not in VERIFICATION_STATUSES:
        raise ValueError("Invalid verification status")

    with get_connection() as conn:
        conn.execute("""
            UPDATE reports
            SET verification_status = ?
            WHERE id = ?
        """, (verification_status, int(report_id)))


def get_reports_by_period(start_date, end_date):
    with get_connection() as conn:
        rows = conn.execute("""
            SELECT * FROM reports
            WHERE created_at >= ? AND created_at <= ?
            ORDER BY created_at DESC
        """, (str(start_date), str(end_date))).fetchall()

    return [dict(row) for row in rows]
