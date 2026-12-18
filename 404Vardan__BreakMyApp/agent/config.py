"""Settings for a mission: which hosts may be tested, and the page, action and time budgets.

Values come from environment variables (or a .env file in the project folder).
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def load_dotenv(path: Path = Path(".env")) -> None:
    """Read KEY=VALUE lines from .env without overriding variables that are already set."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


@dataclass
class Config:
    allowlist: list[str] = field(default_factory=lambda: [
        h.strip() for h in os.getenv("BMA_ALLOWLIST", "127.0.0.1,localhost").split(",") if h.strip()])
    artifact_dir: Path = field(default_factory=lambda: Path(os.getenv("BMA_ARTIFACT_DIR", "./artifacts")))
    max_pages: int = field(default_factory=lambda: _int("BMA_MAX_PAGES", 30))
    max_actions: int = field(default_factory=lambda: _int("BMA_MAX_ACTIONS", 400))
    max_seconds: int = field(default_factory=lambda: _int("BMA_MAX_SECONDS", 240))
    headed: bool = field(default_factory=lambda: os.getenv("BMA_HEADED", "false").lower() in ("1", "true", "yes"))
    slow_mo: int = field(default_factory=lambda: _int("BMA_SLOW_MO", 0))

# Every request the agent makes says it is BreakMyApp, so apps (and DemoKart's duel) can tell it apart.
AGENT_HEADER = {"X-BreakMyApp-Agent": "1"}
