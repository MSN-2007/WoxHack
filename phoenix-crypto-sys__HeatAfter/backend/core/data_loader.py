"""Data loading and slug utilities for the canonical HeatAfter dataset."""

import csv
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

from backend.config import RAW_DATA_DIR


def make_zone_slug(zone_name: str) -> str:
    """Convert a zone display name into a stable URL-safe identifier."""
    slug = re.sub(r"[^a-z0-9]+", "-", zone_name.strip().lower()).strip("-")
    return slug


def load_zones_json(path: Optional[Path] = None) -> List[Dict[str, Any]]:
    """Load zone records from JSON."""
    file_path = path or (RAW_DATA_DIR / "zones.json")
    if not file_path.exists():
        raise FileNotFoundError(f"Zones JSON dataset not found at: {file_path}")
    with file_path.open("r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        raise ValueError("zones.json must contain a top-level JSON array of zone objects.")
    return data


def load_zones_csv(path: Optional[Path] = None) -> pd.DataFrame:
    """Load zone records from CSV as a pandas DataFrame without silently mutating values."""
    file_path = path or (RAW_DATA_DIR / "zones.csv")
    if not file_path.exists():
        raise FileNotFoundError(f"Zones CSV dataset not found at: {file_path}")
    return pd.read_csv(file_path)


def load_zones_csv_rows(path: Optional[Path] = None) -> List[Dict[str, Any]]:
    """Load raw CSV rows using Python's csv.DictReader for exact schema and cell inspection."""
    file_path = path or (RAW_DATA_DIR / "zones.csv")
    if not file_path.exists():
        raise FileNotFoundError(f"Zones CSV dataset not found at: {file_path}")
    with file_path.open("r", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))
