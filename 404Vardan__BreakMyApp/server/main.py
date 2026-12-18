"""BreakMyApp backend (port 8100): missions, live events, bugs, re-tests, scoreboard, artifacts.

  uvicorn server.main:app --port 8100
"""
from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from agent.config import load_dotenv

load_dotenv()

from .db import DB  # noqa: E402  (.env must be read before the database path is)
from .routes import artifacts, bugs, demo, duel, missions, projects  # noqa: E402
from .runs import Runs  # noqa: E402

app = FastAPI(title="BreakMyApp API", version="0.2.0")
# Local dashboard, the Vercel site and its previews; add more with BMA_CORS_ORIGINS (comma-separated).
ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000",
           *[o.strip() for o in os.getenv("BMA_CORS_ORIGINS", "").split(",") if o.strip()]]
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_origin_regex=r"https://break-my-app[\w-]*\.vercel\.app",
                   allow_methods=["*"], allow_headers=["*"])

app.state.db = DB()
app.state.runs = Runs(app.state.db)

for module in (missions, bugs, demo, artifacts, projects, duel):
    app.include_router(module.router)


@app.get("/api/health")
def alive() -> dict:
    return {"ok": True}
