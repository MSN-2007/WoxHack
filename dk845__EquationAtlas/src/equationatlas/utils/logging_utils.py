"""Shared logging: one log file for the pipeline, plus console output."""
import logging

from equationatlas.config import settings

_configured = False


def get_logger(name: str) -> logging.Logger:
    global _configured
    if not _configured:
        settings.LOG_DIR.mkdir(parents=True, exist_ok=True)
        root = logging.getLogger("equationatlas")
        root.setLevel(logging.INFO)
        formatter = logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")

        file_handler = logging.FileHandler(settings.LOG_DIR / "pipeline.log", encoding="utf-8")
        file_handler.setFormatter(formatter)
        console = logging.StreamHandler()
        console.setFormatter(formatter)

        root.addHandler(file_handler)
        root.addHandler(console)
        root.propagate = False
        _configured = True
    return logging.getLogger(f"equationatlas.{name}")
