from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

from backend.app.tools import ToolSpec

_MAX_RESPONSE_BYTES = 2 * 1024 * 1024


def fetch_page(url: str, *, max_chars: int = 3_500, timeout: float = 10.0) -> dict[str, Any]:
    """Fetch a public HTTP(S) page and extract clean readable text."""
    cleaned_url = url.strip()
    parsed = urlparse(cleaned_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return {
            "url": cleaned_url,
            "reachable": False,
            "status_code": None,
            "title": "",
            "text": "",
            "error": "Invalid HTTP(S) URL.",
        }

    try:
        with httpx.Client(
            timeout=timeout,
            follow_redirects=True,
            max_redirects=5,
            headers={"User-Agent": "Mozilla/5.0 (compatible; IdeaSiege/1.0)"},
        ) as client:
            resp = client.get(cleaned_url)
            status = resp.status_code
            content_type = resp.headers.get("content-type", "").lower()
            raw_bytes = resp.content[:_MAX_RESPONSE_BYTES]
            if status >= 400:
                return {
                    "url": str(resp.url),
                    "reachable": False,
                    "status_code": status,
                    "title": "",
                    "text": "",
                    "error": f"HTTP {status}",
                }

            if any(
                t in content_type
                for t in ("text/html", "application/xhtml+xml", "text/plain", "application/json", "")
            ):
                decoded = raw_bytes.decode(resp.encoding or "utf-8", errors="replace")
            else:
                return {
                    "url": str(resp.url),
                    "reachable": True,
                    "status_code": status,
                    "title": "",
                    "text": "",
                    "error": f"Unsupported content-type: {content_type}",
                }

            if "html" in content_type or "<html" in decoded[:500].lower():
                soup = BeautifulSoup(decoded, "html.parser")
                title = soup.title.get_text(" ", strip=True) if soup.title else ""
                for tag in soup(["script", "style", "noscript", "svg"]):
                    tag.decompose()
                text = soup.get_text(" ", strip=True)
            else:
                title = ""
                text = decoded

            normalized = re.sub(r"\s+", " ", text).strip()[:max_chars]
            return {
                "url": str(resp.url),
                "reachable": True,
                "status_code": status,
                "title": title,
                "text": normalized,
                "error": None,
            }
    except Exception as exc:
        return {
            "url": cleaned_url,
            "reachable": False,
            "status_code": None,
            "title": "",
            "text": "",
            "error": str(exc),
        }


FETCH_PAGE_TOOL = ToolSpec(
    name="fetch_page",
    description="Fetch a public URL and extract readable text so passages can be verified and quoted verbatim.",
    parameters={
        "type": "object",
        "properties": {
            "url": {"type": "string", "description": "Valid http:// or https:// URL to fetch."},
            "max_chars": {"type": "integer", "description": "Max characters to extract (default 3500)."},
        },
        "required": ["url"],
    },
    fn=fetch_page,
    is_calculator=False,
)
