"""Utilities for loading datasets and metadata across HeatAfter data tiers."""

from pathlib import Path
from typing import Literal
import json
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"

DataTier = Literal["raw", "processed", "sample", "metadata"]


def get_data_path(tier: DataTier, filename: str) -> Path:
    """Return the resolved path for a file inside a given data tier."""
    return DATA_DIR / tier / filename


def load_csv(filename: str, tier: DataTier = "sample") -> pd.DataFrame:
    """Load a CSV dataset from the specified data tier."""
    path = get_data_path(tier, filename)
    if not path.exists():
        raise FileNotFoundError(f"Dataset not found: {path}")
    return pd.read_csv(path)


def load_metadata(filename: str) -> dict:
    """Load a JSON metadata or schema file from data/metadata."""
    path = get_data_path("metadata", filename)
    if not path.exists():
        raise FileNotFoundError(f"Metadata file not found: {path}")
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)
