"""Data layer: storage, PDF/CSV ingestion, extraction, search."""
import hashlib, json, re, sqlite3, time
from pathlib import Path

import fitz  # PyMuPDF
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

ROOT = Path(__file__).resolve().parents[2]
PDF_DIR = ROOT / "data" / "raw" / "pdfs"
BRONZE = ROOT / "data" / "processed" / "bronze"
DB = ROOT / "data" / "processed" / "atlas.db"

# A heading switches the current section until the next heading.
HEADINGS = {
    "Abstract": r"abstract", "Problem": r"introduction|problem|motivation",
    "Methodology": r"method|approach|model|algorithm", "Experiment": r"experiment|evaluation",
    "Datasets": r"data", "Results": r"result|discussion", "Limitations": r"limitation",
    "Conclusion": r"conclusion", "Future work": r"future", "References": r"references",
}
LIMIT = re.compile(r"\b(limitation|future work|we do not|does not (handle|scale|consider)|"
                   r"remains (open|unclear|a challenge)|beyond the scope)", re.I)
MATH = re.compile(r"[=≤≥≈∑∏∫∂∇∈∝←→]")


def query(sql, args=()):
    DB.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    with con:
        rows = [dict(r) for r in con.execute(sql, args)]
    con.close()
    return rows


def init():
    query("CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY, title TEXT, domain TEXT,"
          " source TEXT, pages INT, status TEXT, seconds REAL, error TEXT,"
          " added TEXT DEFAULT CURRENT_TIMESTAMP)")
    query("CREATE TABLE IF NOT EXISTS items(doc TEXT, kind TEXT, section TEXT, page INT, text TEXT)")
    query("CREATE TABLE IF NOT EXISTS reviews(key TEXT PRIMARY KEY, status TEXT)")


def heading_of(line):
    clean = re.sub(r"^[\dIVX.]+\s+", "", line.strip())
    if 3 < len(clean) < 45 and clean[0].isupper() and not clean.endswith("."):
        for name, pattern in HEADINGS.items():
            if re.match(rf"(\w+ )?({pattern})", clean, re.I):
                return name
    return None


def extract(pages):
    """pages: list of (page_number, text). Page 0 means the source has no pages."""
    items, section = [], "Front matter"
    for number, text in pages:
        buffer = []

        def flush():
            body = " ".join(buffer).strip()
            buffer.clear()
            if len(body) < 40 or section == "References":
                return
            items.append(("passage", section, number, body))
            for sentence in re.split(r"(?<=[.!?])\s+", body):
                if LIMIT.search(sentence):
                    items.append(("limitation", section, number, sentence))

        for line in text.splitlines():
            found = heading_of(line)
            if found:
                flush()
                section = found
                continue
            stripped = line.strip()
            if MATH.search(stripped) and 4 < len(stripped) < 120 and len(stripped.split()) < 16:
                items.append(("equation", section, number, stripped))
            buffer.append(stripped)
            if sum(map(len, buffer)) > 700:
                flush()
        flush()
    return items


def save(doc_id, title, domain, source, pages):
    start = time.time()
    try:
        BRONZE.mkdir(parents=True, exist_ok=True)
        (BRONZE / f"{doc_id}.json").write_text(json.dumps(pages), encoding="utf-8")
        items = extract(pages)
        status = "Processed" if items else "Failed"
        error = "" if items else "No extractable text (scanned PDF?)"
    except Exception as exc:
        items, status, error = [], "Failed", str(exc)
    query("DELETE FROM items WHERE doc=?", (doc_id,))
    for item in items:
        query("INSERT INTO items VALUES(?,?,?,?,?)", (doc_id, *item))
    count = max((p for p, _ in pages), default=0)
    query("INSERT OR REPLACE INTO docs(id,title,domain,source,pages,status,seconds,error)"
          " VALUES(?,?,?,?,?,?,?,?)",
          (doc_id, title, domain, str(source), count, status, time.time() - start, error))


def read_pdf(path):
    with fitz.open(path) as pdf:
        return [(i + 1, page.get_text()) for i, page in enumerate(pdf)]


def add_pdf(name, data, domain):
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    doc_id = hashlib.sha1(data).hexdigest()[:12]
    path = PDF_DIR / f"{doc_id}.pdf"
    path.write_bytes(data)
    try:
        pages = read_pdf(path)
    except Exception:
        pages = []
    save(doc_id, Path(name).stem, domain, path, pages)


def add_csv(path, domain, limit):
    frame = pd.read_csv(path, nrows=limit).fillna("")
    cols = [c for c in ("abstract", "paper_text", "article") if c in frame.columns]
    if not cols:
        raise ValueError(f"No text column found. Columns are: {', '.join(frame.columns)}")
    for index, row in frame.iterrows():
        text = "\n".join(f"Abstract\n{row[c]}" if c == "abstract" else str(row[c]) for c in cols)
        doc_id = hashlib.sha1(f"{path}:{index}".encode()).hexdigest()[:12]
        title = str(row.get("title") or f"{Path(path).stem} record {index + 1}")
        save(doc_id, title, domain, path, [(0, text)])


def delete(doc_id):
    query("DELETE FROM items WHERE doc=?", (doc_id,))
    query("DELETE FROM docs WHERE id=?", (doc_id,))
    (BRONZE / f"{doc_id}.json").unlink(missing_ok=True)
    (PDF_DIR / f"{doc_id}.pdf").unlink(missing_ok=True)


def search(text, doc_ids=None, exclude=None, top=5):
    rows = query("SELECT i.*, d.title FROM items i JOIN docs d ON d.id=i.doc WHERE kind='passage'")
    rows = [r for r in rows if (not doc_ids or r["doc"] in doc_ids) and r["doc"] != exclude]
    if not rows:
        return []
    vec = TfidfVectorizer(stop_words="english")
    matrix = vec.fit_transform([r["text"] for r in rows])
    scores = cosine_similarity(vec.transform([text]), matrix)[0]
    ranked = sorted(zip(scores, range(len(rows))), reverse=True)[:top]
    return [{**rows[i], "score": float(s)} for s, i in ranked if s > 0.05]


def concepts(doc_id, top=8):
    text = " ".join(r["text"] for r in query(
        "SELECT text FROM items WHERE doc=? AND kind='passage'", (doc_id,)))
    if not text:
        return []
    vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=top,
                          token_pattern=r"(?u)\b[a-zA-Z]{4,}\b")
    vec.fit([text])
    return list(vec.get_feature_names_out())
