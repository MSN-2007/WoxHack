from __future__ import annotations

import hashlib
import os
from typing import Any, Protocol, Sequence

import httpx
from bs4 import BeautifulSoup
from ddgs import DDGS

from backend.app.config import SEARCH_CACHE_TTL_SECONDS
from backend.app.db import LedgerDB
from backend.app.tools import ToolSpec


class SearchProvider(Protocol):
    name: str

    def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
        ...


class DuckDuckGoProvider:
    name = "duckduckgo"

    def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
        with DDGS() as ddgs:
            raw = list(ddgs.text(query, max_results=max_results))
        results: list[dict[str, str]] = []
        for item in raw:
            url = (item.get("href") or item.get("url") or "").strip()
            if not url.startswith(("http://", "https://")):
                continue
            results.append(
                {
                    "title": (item.get("title") or "").strip(),
                    "url": url,
                    "snippet": (item.get("body") or item.get("snippet") or "").strip(),
                }
            )
        return results


class DuckDuckGoHTMLProvider:
    """Zero-key fallback scraper using DuckDuckGo HTML endpoint when ddgs package breaks."""

    name = "duckduckgo_html"

    def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
        resp = httpx.post(
            "https://html.duckduckgo.com/html/",
            data={"q": query},
            headers={"User-Agent": "Mozilla/5.0 (compatible; IdeaSiege/1.0)"},
            timeout=12.0,
            follow_redirects=True,
        )
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        results: list[dict[str, str]] = []
        for node in soup.select(".result")[:max_results]:
            link = node.select_one("a.result__a")
            snippet_el = node.select_one(".result__snippet")
            if link is None:
                continue
            url = str(link.get("href") or "").strip()
            if not url.startswith(("http://", "https://")):
                continue
            results.append(
                {
                    "title": link.get_text(" ", strip=True),
                    "url": url,
                    "snippet": snippet_el.get_text(" ", strip=True) if snippet_el else "",
                }
            )
        return results


class SearXNGProvider:
    """Optional free self-hosted/public SearXNG JSON search fallback."""

    name = "searxng"

    def __init__(self, base_url: str) -> None:
        self.base_url = base_url.rstrip("/")

    def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
        resp = httpx.get(
            f"{self.base_url}/search",
            params={"q": query, "format": "json"},
            headers={"User-Agent": "IdeaSiege/1.0"},
            timeout=12.0,
        )
        resp.raise_for_status()
        payload = resp.json()
        results: list[dict[str, str]] = []
        for item in payload.get("results", [])[:max_results]:
            url = (item.get("url") or "").strip()
            if not url.startswith(("http://", "https://")):
                continue
            results.append(
                {
                    "title": (item.get("title") or "").strip(),
                    "url": url,
                    "snippet": (item.get("content") or "").strip(),
                }
            )
        return results


class WikipediaSearchProvider:
    """Reliable final free fallback via MediaWiki search API."""

    name = "wikipedia"

    def search(self, query: str, *, max_results: int = 5) -> list[dict[str, str]]:
        resp = httpx.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srlimit": max_results,
                "format": "json",
            },
            headers={"User-Agent": "IdeaSiege/1.0"},
            timeout=10.0,
        )
        resp.raise_for_status()
        hits = resp.json().get("query", {}).get("search", [])
        results: list[dict[str, str]] = []
        for hit in hits:
            title = (hit.get("title") or "").strip()
            if not title:
                continue
            slug = title.replace(" ", "_")
            snippet = BeautifulSoup(hit.get("snippet") or "", "html.parser").get_text(" ", strip=True)
            results.append(
                {
                    "title": title,
                    "url": f"https://en.wikipedia.org/wiki/{slug}",
                    "snippet": snippet,
                }
            )
        return results


class MultiSearchClient:
    """Unified multi-provider web search with optional SQLite query-hash caching."""

    def __init__(
        self,
        providers: Sequence[SearchProvider] | None = None,
        *,
        db: LedgerDB | None = None,
        use_cache: bool = True,
    ) -> None:
        if providers is not None:
            self.providers = list(providers)
        else:
            default_providers: list[SearchProvider] = [DuckDuckGoProvider()]
            searx_url = os.getenv("SEARXNG_URL", "").strip()
            if searx_url:
                default_providers.append(SearXNGProvider(searx_url))
            default_providers.extend([DuckDuckGoHTMLProvider(), WikipediaSearchProvider()])
            self.providers = default_providers
        self.db = db
        self.use_cache = use_cache

    @staticmethod
    def query_hash(query: str, max_results: int) -> str:
        key = f"web_search::{query.strip().lower()}::{max_results}"
        return hashlib.sha256(key.encode("utf-8")).hexdigest()

    def search(self, query: str, *, max_results: int = 5) -> dict[str, Any]:
        cleaned = query.strip()
        if not cleaned:
            raise ValueError("Search query cannot be blank.")

        qhash = self.query_hash(cleaned, max_results)
        if self.use_cache and self.db is not None:
            cached = self.db.get_cached_search(qhash)
            if cached is not None:
                return {
                    "query": cleaned,
                    "provider": "cache",
                    "cached": True,
                    "results": cached,
                }

        errors: list[str] = []
        for provider in self.providers:
            try:
                results = provider.search(cleaned, max_results=max_results)
                if results:
                    if self.use_cache and self.db is not None:
                        self.db.set_cached_search(
                            query_hash=qhash,
                            provider=provider.name,
                            query=cleaned,
                            results=results,
                            ttl_seconds=SEARCH_CACHE_TTL_SECONDS,
                        )
                    return {
                        "query": cleaned,
                        "provider": provider.name,
                        "cached": False,
                        "results": results,
                    }
            except Exception as exc:
                errors.append(f"{provider.name}: {exc}")

        return {
            "query": cleaned,
            "provider": "none",
            "cached": False,
            "results": [],
            "errors": errors,
        }


def make_web_search_tool(client: MultiSearchClient | None = None) -> ToolSpec:
    search_client = client or MultiSearchClient()

    def _run(query: str, max_results: int = 3) -> dict[str, Any]:
        return search_client.search(query, max_results=max_results)

    return ToolSpec(
        name="web_search",
        description="Search the public web for incidents, benchmarks, pricing, and postmortems.",
        parameters={
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Search query string."},
                "max_results": {"type": "integer", "description": "Max results (default 3)."},
            },
            "required": ["query"],
        },
        fn=_run,
        is_calculator=False,
    )
