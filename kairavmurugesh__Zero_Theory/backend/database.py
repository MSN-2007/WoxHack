
import aiosqlite
from pathlib import Path

DATABASE_PATH = Path(__file__).parent / "triax.db"


async def get_db():
    async with aiosqlite.connect(DATABASE_PATH) as db:
        db.row_factory = aiosqlite.Row
        yield db


async def initialize_db():
    async with aiosqlite.connect(DATABASE_PATH) as db:

        await db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (
                    role IN ('RECEPTIONIST', 'RADIOLOGIST')
                ),
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                age INTEGER NOT NULL,
                gender TEXT NOT NULL,
                contact TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS scans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_id INTEGER NOT NULL,
                image_path TEXT NOT NULL,
                heatmap_path TEXT,
                prediction TEXT,
                confidence REAL,
                urgency_score REAL,
                priority_tier TEXT,
                ai_summary TEXT,
                all_findings_json TEXT,
                token_number INTEGER,
                status TEXT DEFAULT 'PROCESSING',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                reviewed_at TEXT,
                FOREIGN KEY (patient_id) REFERENCES patients(id)
            )
        """)

        cursor = await db.execute("PRAGMA table_info(scans)")
        columns = [row[1] for row in await cursor.fetchall()]

        if "all_findings_json" not in columns:
            await db.execute("""
                ALTER TABLE scans
                ADD COLUMN all_findings_json TEXT
            """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                scan_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                performed_by TEXT NOT NULL,
                notes TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (scan_id) REFERENCES scans(id)
            )
        """)

        await db.execute("""
            CREATE INDEX IF NOT EXISTS idx_scans_priority
            ON scans(priority_tier, urgency_score)
        """)

        await db.commit()
