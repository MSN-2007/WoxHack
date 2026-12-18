"""Orchestrates Bronze -> Silver -> Gold for one PDF.

A failure in one document is recorded and returned, and does not stop a batch run.
"""
from pathlib import Path

from equationatlas.layers.bronze.ingest import ingest_pdf
from equationatlas.layers.gold.build import build_gold
from equationatlas.layers.silver.clean import build_silver
from equationatlas.utils import db
from equationatlas.utils.logging_utils import get_logger

log = get_logger("pipeline")


def process_pdf(pdf_path, domain: str) -> dict:
    pdf_path = Path(pdf_path)
    db.init_db()
    result = {"file": pdf_path.name, "domain": domain, "doc_id": None, "status": None, "error": None}
    log.info("Processing %s (domain=%s)", pdf_path.name, domain)

    try:
        doc_id, status = ingest_pdf(pdf_path, domain)
        result["doc_id"] = doc_id
        if status == "duplicate":
            result["status"] = "duplicate"
            return result

        with db.stage(doc_id, "silver"):
            build_silver(doc_id, domain)
        db.set_status(doc_id, "silver_done")

        with db.stage(doc_id, "gold"):
            build_gold(doc_id, domain)
        db.set_status(doc_id, "gold_done")
        result["status"] = "gold_done"
    except Exception as exc:
        result["status"] = "failed"
        result["error"] = str(exc)
        log.error("Failed %s: %s", pdf_path.name, exc)

    return result
