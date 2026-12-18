"""PDF text extraction with page numbers, using PyMuPDF.

Text is returned per page and per text block. Blocks usually correspond to
paragraphs or headings, which the silver layer uses as its unit of analysis.
"""
import fitz  # PyMuPDF


class ExtractionError(Exception):
    """Raised when a PDF cannot be read or contains no usable text."""


def extract_pdf(path) -> dict:
    try:
        doc = fitz.open(path)
    except Exception as exc:
        raise ExtractionError(f"Cannot open PDF: {exc}") from exc

    try:
        if doc.needs_pass:
            raise ExtractionError("PDF is password-protected")
        if doc.page_count == 0:
            raise ExtractionError("PDF has no pages")

        raw_meta = doc.metadata or {}
        metadata = {k: (raw_meta.get(k) or None) for k in ("title", "author", "subject", "creationDate")}

        pages = []
        for index, page in enumerate(doc, start=1):
            # Each block is (x0, y0, x1, y1, text, block_no, block_type); type 0 is text
            blocks = [b[4].strip() for b in page.get_text("blocks", sort=True) if b[6] == 0 and b[4].strip()]
            text = "\n".join(blocks)
            pages.append({"page": index, "text": text, "blocks": blocks, "char_count": len(text)})

        empty_pages = [p["page"] for p in pages if p["char_count"] == 0]
        if len(empty_pages) == len(pages):
            raise ExtractionError("No extractable text (scanned PDF; OCR is needed)")

        return {
            "page_count": doc.page_count,
            "metadata": metadata,
            "pages": pages,
            "empty_pages": empty_pages,
        }
    finally:
        doc.close()
