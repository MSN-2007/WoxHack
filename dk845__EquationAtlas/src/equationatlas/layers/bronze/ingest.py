"""Bronze layer: keep the original PDF, extract raw text, assign a document ID.

The document ID is derived from the file's SHA-256 hash, so the same PDF always
gets the same ID and duplicates are detected automatically. The source file in
the raw folder is never modified.
"""
import hashlib
import shutil
from pathlib import Path

from equationatlas.config import settings
from equationatlas.parsing.pdf_parser import extract_pdf
from equationatlas.utils import db
from equationatlas.utils.io_utils import write_json
from equationatlas.utils.logging_utils import get_logger

log = get_logger("bronze")


def sha256_file(path, chunk_size: int = 1024 * 1024) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(chunk_size), b""):
            digest.update(chunk)
    return digest.hexdigest()


def ingest_pdf(pdf_path, domain: str):
    """Return (doc_id, status). Status is 'bronze_done' or 'duplicate'.

    Raises ExtractionError if the PDF cannot be read; the failure is recorded in the database.
    """
    pdf_path = Path(pdf_path)
    sha = sha256_file(pdf_path)
    doc_id = f"doc_{sha[:12]}"

    existing = db.get_document_by_hash(sha)
    if existing and existing["status"] == "gold_done":
        log.info("Duplicate skipped: %s matches %s", pdf_path.name, existing["doc_id"])
        return existing["doc_id"], "duplicate"

    doc_dir = settings.BRONZE_DIR / domain / doc_id
    stored_pdf = doc_dir / "original.pdf"
    base = {
        "doc_id": doc_id,
        "domain": domain,
        "original_name": pdf_path.name,
        "sha256": sha,
        "bronze_path": str(stored_pdf),
        "ingested_at": db.now(),
    }
    db.upsert_document({**base, "status": "bronze_started", "page_count": None, "title": None, "error": None})

    with db.stage(doc_id, "bronze"):
        doc_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(pdf_path, stored_pdf)
        extraction = extract_pdf(stored_pdf)
        write_json(doc_dir / "extraction.json", {
            "doc_id": doc_id,
            "source_file": pdf_path.name,
            **extraction,
        })

    db.upsert_document({
        **base,
        "status": "bronze_done",
        "page_count": extraction["page_count"],
        "title": extraction["metadata"].get("title"),
        "error": None,
    })
    log.info("Bronze complete: %s -> %s (%d pages)", pdf_path.name, doc_id, extraction["page_count"])
    return doc_id, "bronze_done"
