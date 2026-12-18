"""Central paths and settings. All other modules read locations from here."""
from pathlib import Path

# src/equationatlas/config/settings.py -> project root is three levels up from this file's package
PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = PROJECT_ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
BRONZE_DIR = PROCESSED_DIR / "bronze"
SILVER_DIR = PROCESSED_DIR / "silver"
GOLD_DIR = PROCESSED_DIR / "gold"

# Pipeline metadata lives in its own database, separate from the root-level database.sqlite
DB_PATH = PROCESSED_DIR / "equationatlas.db"

LOG_DIR = PROJECT_ROOT / "logs" / "pipeline"
