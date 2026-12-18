import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(
    title="PLAYTRACE API",
    description="Game-specific performance analytics and evidence-based coaching.",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = Path(__file__).resolve().parent.parent / "playtrace.db"


def connect():
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    return db


def initialise_database():
    with connect() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL,
                duration_seconds INTEGER NOT NULL, hits INTEGER NOT NULL,
                misses INTEGER NOT NULL, accuracy REAL NOT NULL,
                avg_reaction_ms REAL NOT NULL, score INTEGER NOT NULL,
                events_json TEXT NOT NULL, created_at TEXT NOT NULL
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS game_matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                game TEXT NOT NULL, player TEXT NOT NULL, source TEXT NOT NULL,
                match_date TEXT NOT NULL, metrics_json TEXT NOT NULL,
                analysis_json TEXT NOT NULL, created_at TEXT NOT NULL
            )
        """)


initialise_database()


class GameplayEvent(BaseModel):
    hit: bool
    reaction_ms: int = Field(default=0, ge=0, le=30000)
    x: float = Field(ge=0, le=100)
    y: float = Field(ge=0, le=100)
    at_ms: int = Field(ge=0, le=30000)


class SessionInput(BaseModel):
    mode: Literal["QUICKDRAW"] = "QUICKDRAW"
    duration_seconds: int = Field(default=30, ge=1, le=300)
    events: list[GameplayEvent] = Field(default_factory=list, max_length=1000)


class GameMatchInput(BaseModel):
    game: Literal["PUBG_PC", "CS2", "FORTNITE"]
    player: str = Field(default="Player", min_length=1, max_length=40)
    source: Literal["manual", "demo"] = "manual"
    match_date: str = Field(default="Today", max_length=40)
    kills: float | None = Field(default=None, ge=0, le=200)
    deaths: float | None = Field(default=None, ge=0, le=200)
    assists: float | None = Field(default=None, ge=0, le=200)
    damage: float | None = Field(default=None, ge=0, le=100000)
    survival_minutes: float | None = Field(default=None, ge=0, le=300)
    placement: float | None = Field(default=None, ge=1, le=100)
    wins: float | None = Field(default=None, ge=0, le=100)
    headshot_pct: float | None = Field(default=None, ge=0, le=100)
    revives: float | None = Field(default=None, ge=0, le=100)
    adr: float | None = Field(default=None, ge=0, le=1000)
    kast_pct: float | None = Field(default=None, ge=0, le=100)
    utility_damage: float | None = Field(default=None, ge=0, le=10000)
    flash_assists: float | None = Field(default=None, ge=0, le=100)
    rounds_won: float | None = Field(default=None, ge=0, le=100)
    rounds_played: float | None = Field(default=None, ge=1, le=100)
    accuracy_pct: float | None = Field(default=None, ge=0, le=100)
    eliminations: float | None = Field(default=None, ge=0, le=200)
    builds: float | None = Field(default=None, ge=0, le=10000)
    edits: float | None = Field(default=None, ge=0, le=10000)
    materials_used: float | None = Field(default=None, ge=0, le=100000)


REQUIRED = {
    "PUBG_PC": ["kills", "deaths", "damage", "survival_minutes", "placement"],
    "CS2": ["kills", "deaths", "assists", "adr", "headshot_pct", "kast_pct", "rounds_played"],
    "FORTNITE": ["eliminations", "deaths", "damage", "placement", "accuracy_pct"],
}

LABELS = {
    "PUBG_PC": "PUBG PC", "CS2": "Counter-Strike 2", "FORTNITE": "Fortnite"
}


def analyse_match(data: dict):
    game = data["game"]
    m = {key: value for key, value in data.items() if key in REQUIRED[game] or key in {
        "kills", "deaths", "assists", "damage", "survival_minutes", "placement",
        "wins", "headshot_pct", "revives", "adr", "kast_pct", "utility_damage",
        "flash_assists", "rounds_won", "rounds_played", "accuracy_pct",
        "eliminations", "builds", "edits", "materials_used"
    } and value is not None}
    insights = []
    metrics = []

    def add_metric(label, value, suffix="", context=""):
        if value is not None:
            metrics.append({"label": label, "value": round(value, 1), "suffix": suffix, "context": context})

    kills = m.get("kills", m.get("eliminations", 0)) or 0
    deaths = m.get("deaths", 0) or 0
    kd = round(kills / max(deaths, 1), 2)
    add_metric("K/D ratio", kd, "x", "Combat efficiency")

    if game == "PUBG_PC":
        add_metric("Damage dealt", m.get("damage"), "", "Total match damage")
        add_metric("Survival time", m.get("survival_minutes"), " min", "Time alive")
        add_metric("Final placement", m.get("placement"), "", "Lower is better")
        add_metric("Headshot rate", m.get("headshot_pct"), "%", "Aim precision")
        add_metric("Revives", m.get("revives"), "", "Squad support")
        if kd < 1:
            insights.append(("Combat conversion needs work", f"You recorded a {kd:.2f} K/D. Review fights where you take damage before securing a knock; prioritise cover and taking fights with an escape route.", "high"))
        if (m.get("survival_minutes") or 0) < 12:
            insights.append(("Survival window is short", "Your reported survival time is under 12 minutes. Review early rotations, landing contests and whether you are moving into the next safe zone early enough.", "medium"))
        if (m.get("damage") or 0) < 250:
            insights.append(("Low damage output", "Your damage total is below 250. Look for more controlled mid-game engagements and avoid spending the match looting without creating impact.", "medium"))
        if m.get("placement", 100) <= 5:
            insights.append(("Strong placement", "You reached the top five. Study the rotations and positioning that helped you survive into the late game, then repeat those decisions.", "positive"))
        if m.get("revives") is not None and m["revives"] == 0:
            insights.append(("Squad support opportunity", "No revives were recorded. When it is safe, use cover and communication to support knocked teammates instead of taking isolated fights.", "low"))
    elif game == "CS2":
        add_metric("ADR", m.get("adr"), "", "Average damage per round")
        add_metric("Headshot rate", m.get("headshot_pct"), "%", "Aim precision")
        add_metric("KAST", m.get("kast_pct"), "%", "Rounds with kill, assist, survival or trade")
        add_metric("Utility damage", m.get("utility_damage"), "", "Grenade impact")
        add_metric("Flash assists", m.get("flash_assists"), "", "Team utility")
        if (m.get("adr") or 0) < 65:
            insights.append(("Round impact is low", f"Your ADR is {m.get('adr', 0):.0f}. Work on crosshair placement and taking fights with teammate support; aim to contribute damage even in rounds without a kill.", "high"))
        if (m.get("headshot_pct") or 0) < 35:
            insights.append(("Improve first-bullet placement", f"Your headshot rate is {m.get('headshot_pct', 0):.0f}%. Practise keeping your crosshair at head height and pre-aiming common angles before you swing.", "medium"))
        if (m.get("kast_pct") or 0) < 60:
            insights.append(("Stay involved in more rounds", f"Your KAST is {m.get('kast_pct', 0):.0f}%. Review rounds where you die without a trade, assist or survival contribution. Play closer to a teammate when attacking contested areas.", "high"))
        if (m.get("utility_damage") or 0) < 40:
            insights.append(("Get more value from utility", "Your recorded utility damage is below 40. Use grenades to clear common positions, deny space or soften opponents before committing.", "medium"))
        if (m.get("rounds_won") is not None and m.get("rounds_played")):
            win_rate = m["rounds_won"] / m["rounds_played"] * 100
            add_metric("Round win rate", win_rate, "%", "Rounds won")
    elif game == "FORTNITE":
        add_metric("Eliminations", m.get("eliminations"), "", "Players eliminated")
        add_metric("Damage dealt", m.get("damage"), "", "Total match damage")
        add_metric("Placement", m.get("placement"), "", "Lower is better")
        add_metric("Accuracy", m.get("accuracy_pct"), "%", "Shots hit")
        add_metric("Builds placed", m.get("builds"), "", "Building activity")
        add_metric("Edits", m.get("edits"), "", "Edit actions")
        add_metric("Materials used", m.get("materials_used"), "", "Resource spend")
        if (m.get("accuracy_pct") or 0) < 25:
            insights.append(("Shot accuracy needs attention", f"Your reported accuracy is {m.get('accuracy_pct', 0):.0f}%. Practise tracking and shotgun timing in a controlled creative map before taking high-pressure fights.", "high"))
        if (m.get("placement") or 100) > 25:
            insights.append(("Improve rotations and positioning", f"You placed {m.get('placement')}. Plan a route to zone earlier, use natural cover and avoid crossing open ground late.", "medium"))
        if (m.get("builds") or 0) < 20:
            insights.append(("Build usage is limited", "Your build count is low for a build-focused match. Practise quick defensive cover and simple box-up sequences, then focus on editing out safely.", "medium"))
        if (m.get("damage") or 0) < 200:
            insights.append(("Create more fight impact", "Your damage total is below 200. Look for safe opportunities to tag opponents and avoid overcommitting when you do not have an advantage.", "medium"))
        if (m.get("edits") is not None and m["edits"] < 10):
            insights.append(("Add edit practice", "Your recorded edit count is low. Practise a small set of reliable edits and resets rather than attempting complicated sequences under pressure.", "low"))

    if not insights:
        insights.append(("Build on this performance", "No major warning was triggered by the metrics entered. Compare several matches before treating this as a stable pattern, and keep tracking the same stats.", "positive"))

    score = 50
    score += min(20, kd * 8)
    if game == "CS2":
        score += min(15, (m.get("adr") or 0) / 10)
        score += min(15, (m.get("kast_pct") or 0) / 7)
    elif game == "PUBG_PC":
        score += min(15, (m.get("damage") or 0) / 35)
        score += max(0, 15 - (m.get("placement") or 100) * 0.3)
    else:
        score += min(15, (m.get("accuracy_pct") or 0) / 7)
        score += max(0, 15 - (m.get("placement") or 100) * 0.3)
    score = round(max(0, min(100, score)))
    return {
        "game": game, "game_label": LABELS[game], "player": data["player"],
        "source": data["source"], "match_date": data["match_date"],
        "metrics": metrics, "performance_index": score,
        "insights": [{"title": title, "detail": detail, "priority": priority} for title, detail, priority in insights[:4]],
        "disclaimer": "Analysis is based only on the match statistics entered. It is coaching guidance, not a verified replay review or official game rating."
    }


def build_coaching(hits: int, misses: int, accuracy: float, avg_reaction: float, total: int):
    tips = []
    if total == 0:
        return [{"title": "Get your first reps in", "detail": "No target interactions were recorded. Play another round and focus on deliberate shots.", "priority": "start here"}]
    if accuracy < 50:
        tips.append({"title": "Prioritise controlled shots", "detail": f"You hit {hits} of {total} interactions ({accuracy:.0f}% accuracy). Slow down and place the cursor before clicking.", "priority": "high"})
    elif accuracy < 80:
        tips.append({"title": "Build repeatable precision", "detail": f"Your accuracy is {accuracy:.0f}%. Aim for consistency before increasing pace.", "priority": "medium"})
    else:
        tips.append({"title": "Protect your accuracy", "detail": f"You landed {accuracy:.0f}% of your shots. Keep this control while gradually increasing speed.", "priority": "maintain"})
    if avg_reaction > 650:
        tips.append({"title": "Train visual response speed", "detail": f"Your average successful-hit response was {avg_reaction:.0f} ms. Practise short rounds with deliberate target recognition.", "priority": "medium"})
    if misses >= max(3, hits):
        tips.append({"title": "Reduce empty clicks", "detail": f"You recorded {misses} misses. Confirm your aim before clicking.", "priority": "high"})
    return tips[:3]


@app.get("/api/v1/health", tags=["system"])
def health_check():
    return {"status": "ok", "service": "playtrace-api"}


@app.post("/api/v1/matches", tags=["game intelligence"])
def create_match(payload: GameMatchInput):
    data = payload.model_dump()
    missing = [field for field in REQUIRED[data["game"]] if data.get(field) is None]
    if missing:
        raise HTTPException(status_code=422, detail={"message": "Missing required match statistics.", "fields": missing})
    analysis = analyse_match(data)
    created_at = datetime.now(timezone.utc).isoformat()
    try:
        with connect() as db:
            cursor = db.execute(
                "INSERT INTO game_matches (game, player, source, match_date, metrics_json, analysis_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (data["game"], data["player"], data["source"], data["match_date"], json.dumps(data), json.dumps(analysis), created_at),
            )
            match_id = cursor.lastrowid
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail="Could not save this match.") from exc
    return {"id": match_id, **analysis, "created_at": created_at}


@app.get("/api/v1/matches", tags=["game intelligence"])
def list_matches(game: str | None = None):
    try:
        with connect() as db:
            if game:
                rows = db.execute("SELECT id, analysis_json, created_at FROM game_matches WHERE game = ? ORDER BY id DESC LIMIT 50", (game,)).fetchall()
            else:
                rows = db.execute("SELECT id, analysis_json, created_at FROM game_matches ORDER BY id DESC LIMIT 50").fetchall()
        return [{"id": row["id"], **json.loads(row["analysis_json"]), "created_at": row["created_at"]} for row in rows]
    except sqlite3.Error as exc:
        raise HTTPException(status_code=500, detail="Could not load match history.") from exc


@app.post("/api/v1/sessions", tags=["QUICKDRAW"])
def create_session(payload: SessionInput):
    events = payload.events
    hits = sum(1 for event in events if event.hit)
    misses = len(events) - hits
    accuracy = round((hits / len(events)) * 100, 1) if events else 0.0
    reactions = [event.reaction_ms for event in events if event.hit]
    avg_reaction = round(mean(reactions), 1) if reactions else 0.0
    created_at = datetime.now(timezone.utc).isoformat()
    with connect() as db:
        cursor = db.execute(
            "INSERT INTO sessions (mode, duration_seconds, hits, misses, accuracy, avg_reaction_ms, score, events_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (payload.mode, payload.duration_seconds, hits, misses, accuracy, avg_reaction, hits * 100,
             json.dumps([event.model_dump() for event in events]), created_at),
        )
    return {"id": cursor.lastrowid, "mode": payload.mode, "duration_seconds": payload.duration_seconds,
            "hits": hits, "misses": misses, "accuracy": accuracy, "avg_reaction_ms": avg_reaction,
            "score": hits * 100, "coaching": build_coaching(hits, misses, accuracy, avg_reaction, len(events)),
            "created_at": created_at}


@app.get("/api/v1/sessions", tags=["QUICKDRAW"])
def list_sessions():
    with connect() as db:
        rows = db.execute("SELECT id, mode, duration_seconds, hits, misses, accuracy, avg_reaction_ms, score, created_at FROM sessions ORDER BY id DESC LIMIT 50").fetchall()
    return [dict(row) for row in rows]
