"""Gold layer: build the structured research record for one document.

Fields that need entity extraction (Phase 3) are written as null rather than
guessed. Limitation and future-work statements are taken directly from the
paper's text and labelled with how they were found.
"""
from equationatlas.config import settings
from equationatlas.utils import db
from equationatlas.utils.io_utils import read_json, read_jsonl, write_json
from equationatlas.utils.logging_utils import get_logger

log = get_logger("gold")

SCHEMA_VERSION = "0.1"
FUTURE_CUES = {
    "future work", "future research", "future studies", "further work", "future extension",
    "further investigation", "further study", "further research", "left for future",
    "future directions",
}
LIMITATION_SECTIONS = ("limitations",)


def _limit_record(doc_id, prefix, index, candidate, classification):
    return {
        "id": f"{doc_id}_{prefix}{index:03d}",
        "text": candidate["text"],
        "page": candidate["page"],
        "section": candidate["section"],
        "classification": classification,
        "cues": candidate["cues"],
        "source_para_id": candidate["para_id"],
    }


def build_gold(doc_id: str, domain: str) -> dict:
    silver_dir = settings.SILVER_DIR / domain / doc_id
    bronze = read_json(settings.BRONZE_DIR / domain / doc_id / "extraction.json")
    paragraphs = read_jsonl(silver_dir / "paragraphs.jsonl")
    sections = read_json(silver_dir / "sections.json")
    equations = read_json(silver_dir / "equations.json")
    candidates = read_json(silver_dir / "limitation_candidates.json")
    references = read_json(silver_dir / "references.json")
    doc = db.get_document(doc_id) or {}

    abstract = " ".join(p["text"] for p in paragraphs if p["section"] == "abstract") or None

    limitations, future_work, review = [], [], []
    for candidate in candidates:
        if candidate["section"] in LIMITATION_SECTIONS:
            limitations.append(_limit_record(doc_id, "L", len(limitations) + 1, candidate,
                                             "author_stated_limitation"))
        elif FUTURE_CUES & set(candidate["cues"]):
            future_work.append(_limit_record(doc_id, "F", len(future_work) + 1, candidate,
                                             "author_stated_future_work"))
        else:
            review.append(_limit_record(doc_id, "R", len(review) + 1, candidate,
                                        "candidate_needs_review"))

    notes = []
    if abstract is None:
        notes.append("Abstract section not detected; abstract is null.")
    if bronze.get("empty_pages"):
        notes.append(f"Pages with no extractable text: {bronze['empty_pages']}")
    if not references:
        notes.append("No reference entries detected.")
    notes.append("Equations are heuristic candidates; verify against the page image before use.")

    record = {
        "schema_version": SCHEMA_VERSION,
        "doc_id": doc_id,
        "domain": domain,
        "source_file": bronze.get("source_file"),
        "title": doc.get("title"),
        "page_count": bronze["page_count"],
        "abstract": abstract,
        "research_problem": None,
        "research_objectives": None,
        "hypotheses": None,
        "background_concepts": None,
        "methodology": None,
        "algorithms": None,
        "equations": [
            {"eq_id": e["eq_id"], "page": e["page"], "section": e["section"], "text": e["text"],
             "detection": e["detection"]}
            for e in equations
        ],
        "datasets": None,
        "results": None,
        "limitations": limitations,
        "future_work": future_work,
        "conclusions": None,
        "limitation_candidates_for_review": review,
        "references": {"count": len(references), "items": references},
        "argument_map": [{"section": s["section"], "page_start": s["page_start"]} for s in sections],
        "extraction_notes": notes,
    }

    write_json(settings.GOLD_DIR / domain / doc_id / "research_record.json", record)
    log.info("Gold complete: %s (%d limitations, %d future-work statements)",
             doc_id, len(limitations), len(future_work))
    return record
