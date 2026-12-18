from __future__ import annotations

import os
from typing import Any

import httpx

from backend.app.tools import ToolSpec


def github_search(query: str, *, max_results: int = 5, timeout: float = 10.0) -> dict[str, Any]:
    """Search public GitHub repositories for competing open-source projects."""
    cleaned = query.strip()
    if not cleaned:
        raise ValueError("GitHub search query cannot be blank.")

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "IdeaSiege/1.0",
    }
    token = os.getenv("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"

    try:
        resp = httpx.get(
            "https://api.github.com/search/repositories",
            params={"q": cleaned, "sort": "stars", "order": "desc", "per_page": max_results},
            headers=headers,
            timeout=timeout,
        )
        resp.raise_for_status()
        items = resp.json().get("items", [])
        results: list[dict[str, Any]] = []
        for repo in items:
            full_name = repo.get("full_name") or ""
            desc = (repo.get("description") or "").strip()
            stars = repo.get("stargazers_count") or 0
            lang = repo.get("language") or "unknown"
            results.append(
                {
                    "full_name": full_name,
                    "url": repo.get("html_url") or "",
                    "description": desc,
                    "stars": stars,
                    "language": lang,
                    "updated_at": repo.get("updated_at") or "",
                    "snippet": f"{full_name} ({stars} stars, {lang}): {desc}".strip(),
                }
            )
        return {"query": cleaned, "provider": "github_rest", "results": results}
    except Exception as exc:
        return {"query": cleaned, "provider": "github_rest", "results": [], "error": str(exc)}


GITHUB_SEARCH_TOOL = ToolSpec(
    name="github_search",
    description="Search public GitHub repositories for open-source competitors and adoption metrics.",
    parameters={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "GitHub repository search query."},
            "max_results": {"type": "integer", "description": "Max repos to return (default 5)."},
        },
        "required": ["query"],
    },
    fn=github_search,
    is_calculator=False,
)
