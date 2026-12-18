"""Silver layer: clean extracted text and segment it into structured units.

Outputs (per document, under data/processed/silver/<domain>/<doc_id>/):
  paragraphs.jsonl            paragraphs with page and section
  sections.json               detected section headings with start page
  equations.json              heuristic equation candidates with page
  citations.json              inline citation markers with page
  references.json             bibliography entries
  limitation_candidates.json  sentences containing limitation or future-work cues
  silver_summary.json         counts for the pipeline monitor

Equation and limitation detection are heuristics. Gold-layer records keep the
detection method so these can be reviewed later.
"""
import re
from collections import Counter

from equationatlas.config import settings
from equationatlas.utils.io_utils import read_json, write_json, write_jsonl
from equationatlas.utils.logging_utils import get_logger

log = get_logger("silver")

# Ordered: longer or more specific phrases first
SECTION_KEYWORDS = [
    ("related work", "related_work"),
    ("future work", "future_work"),
    ("future directions", "future_work"),
    ("experimental setup", "experiments"),
    ("acknowledgements", "acknowledgements"),
    ("acknowledgments", "acknowledgements"),
    ("limitations", "limitations"),
    ("limitation", "limitations"),
    ("conclusions", "conclusion"),
    ("conclusion", "conclusion"),
    ("references", "references"),
    ("bibliography", "references"),
    ("abstract", "abstract"),
    ("introduction", "introduction"),
    ("background", "background"),
    ("methodology", "methodology"),
    ("methods", "methodology"),
    ("method", "methodology"),
    ("approach", "methodology"),
    ("experiments", "experiments"),
    ("evaluation", "experiments"),
    ("results", "results"),
    ("discussion", "discussion"),
    ("appendix", "appendix"),
]

NUMBERING = re.compile(r"^(?:\d+(?:\.\d+)*\.?|[IVXLC]+\.|[A-Z]\.)\s+")
PAGE_NUMBER_LINE = re.compile(r"\d{1,4}")
MATH_SYMBOLS = set("=+−×÷^_<>≤≥≈∑∫√∈∀∃αβγδθλμσπΣΠ|")
CITATION = re.compile(r"\[\d+(?:\s*[,–-]\s*\d+)*\]")
SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z\[(\"'])")
LIMITATION_CUES = (
    "limitation", "future work", "future research", "future studies", "further work",
    "future extension", "further investigation", "further study", "further research",
    "left for future", "remains open", "open question", "we leave", "not evaluated",
    "does not", "do not", "did not", "cannot", "only ", "assum",
)


def normalise_block(text: str) -> list:
    """Return cleaned, non-empty lines for one PDF text block."""
    text = text.replace("\u00ad", "").replace("\r", "")
    text = re.sub(r"([a-z])-\n([a-z])", r"\1\2", text)  # rejoin words split across lines
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.split("\n")]
    return [line for line in lines if line]


def detect_heading(line: str):
    """Return the canonical section name if the line is a section heading, else None."""
    line = line.strip()
    if not line or len(line) > 70 or line.endswith((".", ",", ";")):
        return None
    norm = NUMBERING.sub("", line).strip().rstrip(":").lower()
    if not norm or len(norm.split()) > 6:
        return None
    for phrase, name in SECTION_KEYWORDS:
        if norm == phrase or (norm.startswith(phrase + " ") and len(norm.split()) <= 4):
            return name
    return None


def is_equation(line: str) -> bool:
    """Heuristic: a short line with several math symbols, typically containing '='."""
    if len(line) > 250 or len(line.split()) > 14:
        return False
    if line.lower().startswith(("table ", "figure ", "fig. ")):
        return False
    symbols = sum(ch in MATH_SYMBOLS for ch in line)
    return symbols >= 3 or ("=" in line and symbols >= 2)


def split_sentences(text: str) -> list:
    return [s.strip() for s in SENTENCE_SPLIT.split(text) if s.strip()]


def strip_repeated_lines(pages: list) -> None:
    """Remove running headers, footers and bare page numbers in place."""
    if len(pages) >= 4:
        counts = Counter()
        for page in pages:
            counts.update({line for block in page["blocks"] for line in block})
        threshold = max(3, len(pages) // 2)
        repeated = {line for line, n in counts.items() if n >= threshold and len(line) <= 100}
    else:
        repeated = set()

    for page in pages:
        cleaned = []
        for block in page["blocks"]:
            kept = [l for l in block if l not in repeated and not PAGE_NUMBER_LINE.fullmatch(l)]
            if kept:
                cleaned.append(kept)
        page["blocks"] = cleaned


def build_structure(bronze: dict) -> list:
    pages = []
    for p in bronze["pages"]:
        blocks = [normalise_block(b) for b in (p.get("blocks") or [p["text"]])]
        pages.append({"page": p["page"], "blocks": [b for b in blocks if b]})
    strip_repeated_lines(pages)
    return pages


def segment(pages: list, doc_id: str):
    """Split pages into sections, paragraphs and equation candidates. Exact duplicate paragraphs are dropped."""
    sections, paragraphs, equations = [], [], []
    seen_text = set()
    state = {"section": "front_matter"}

    for page_info in pages:
        page = page_info["page"]
        for block in page_info["blocks"]:
            body = []

            def flush():
                text = " ".join(body).strip()
                body.clear()
                if text and text not in seen_text:
                    seen_text.add(text)
                    paragraphs.append({
                        "para_id": f"{doc_id}_p{len(paragraphs) + 1:05d}",
                        "page": page,
                        "section": state["section"],
                        "text": text,
                    })

            for line in block:
                heading = detect_heading(line)
                if heading:
                    flush()
                    state["section"] = heading
                    sections.append({"section": heading, "page_start": page, "heading_text": line})
                elif is_equation(line):
                    flush()
                    equations.append({
                        "eq_id": f"{doc_id}_eq{len(equations) + 1:04d}",
                        "page": page,
                        "section": state["section"],
                        "text": line,
                        "detection": "heuristic",
                    })
                else:
                    body.append(line)
            flush()

    return sections, paragraphs, equations


def find_limitation_candidates(paragraphs: list) -> list:
    out = []
    for para in paragraphs:
        for sentence in split_sentences(para["text"]):
            low = sentence.lower()
            cues = [c for c in LIMITATION_CUES if c in low]
            if cues:
                out.append({
                    "page": para["page"],
                    "section": para["section"],
                    "text": sentence,
                    "cues": cues,
                    "para_id": para["para_id"],
                })
    return out


def extract_references(paragraphs: list) -> list:
    refs = []
    for para in paragraphs:
        if para["section"] != "references":
            continue
        for part in re.split(r"(?=\[\d+\]\s)", para["text"]):
            part = part.strip()
            if len(part) > 15:
                refs.append({"ref_index": len(refs) + 1, "page": para["page"], "text": part})
    return refs


def extract_citations(paragraphs: list) -> list:
    out = []
    for para in paragraphs:
        if para["section"] == "references":
            continue
        for match in CITATION.finditer(para["text"]):
            out.append({"para_id": para["para_id"], "page": para["page"], "marker": match.group(0)})
    return out


def build_silver(doc_id: str, domain: str) -> dict:
    bronze = read_json(settings.BRONZE_DIR / domain / doc_id / "extraction.json")
    pages = build_structure(bronze)
    sections, paragraphs, equations = segment(pages, doc_id)
    limitations = find_limitation_candidates(paragraphs)
    references = extract_references(paragraphs)
    citations = extract_citations(paragraphs)

    out_dir = settings.SILVER_DIR / domain / doc_id
    write_jsonl(out_dir / "paragraphs.jsonl", paragraphs)
    write_json(out_dir / "sections.json", sections)
    write_json(out_dir / "equations.json", equations)
    write_json(out_dir / "citations.json", citations)
    write_json(out_dir / "references.json", references)
    write_json(out_dir / "limitation_candidates.json", limitations)

    summary = {
        "doc_id": doc_id,
        "sections_found": sorted({s["section"] for s in sections}),
        "section_count": len(sections),
        "paragraph_count": len(paragraphs),
        "equation_candidates": len(equations),
        "citation_markers": len(citations),
        "reference_count": len(references),
        "limitation_candidates": len(limitations),
    }
    write_json(out_dir / "silver_summary.json", summary)
    log.info("Silver complete: %s (%d paragraphs, %d equation candidates)",
             doc_id, len(paragraphs), len(equations))
    return summary
