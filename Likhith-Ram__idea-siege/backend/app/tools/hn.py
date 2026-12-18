from __future__ import annotations

from typing import Any

import httpx

from backend.app.tools import ToolSpec


def hn_search(query: str, *, max_results: int = 5, timeout: float = 10.0) -> dict[str, Any]:
    """Search Hacker News stories via the free Algolia HN API."""
    cleaned = query.strip()
    if not cleaned:
        raise ValueError("HN search query cannot be blank.")

    try:
        resp = httpx.get(
            "https://hn.algolia.com/api/v1/search",
            params={"query": cleaned, "tags": "story", "hitsPerPage": max_results},
            headers={"User-Agent": "IdeaSiege/1.0"},
            timeout=timeout,
        )
        resp.raise_for_status()
        hits = resp.json().get("hits", [])
        results: list[dict[str, Any]] = []
        for hit in hits:
            object_id = hit.get("objectID", "")
            hn_url = f"https://news.ycombinator.com/item?id={object_id}" if object_id else ""
            story_url = (hit.get("url") or "").strip() or hn_url
            title = (hit.get("title") or "").strip()
            points = hit.get("points") or 0
            comments = hit.get("num_comments") or 0
            story_text = (hit.get("story_text") or "").strip()
            snippet = story_text or f"{title} ({points} points, {comments} comments on Hacker News)"
            results.append(
                {
                    "title": title,
                    "url": story_url,
                    "hn_url": hn_url,
                    "points": points,
                    "num_comments": comments,
                    "created_at": hit.get("created_at") or "",
                    "snippet": snippet,
                }
            )
        return {"query": cleaned, "provider": "hn_algolia", "results": results}
    except Exception as exc:
        return {"query": cleaned, "provider": "hn_algolia", "results": [], "error": str(exc)}


HN_SEARCH_TOOL = ToolSpec(
    name="hn_search",
    description="Search Hacker News discussions and Show HN/postmortem threads via Algolia API.",
    parameters={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Hacker News search query."},
            "max_results": {"type": "integer", "description": "Max hits to return (default 5)."},
        },
        "required": ["query"],
    },
    fn=hn_search,
    is_calculator=False,
)
