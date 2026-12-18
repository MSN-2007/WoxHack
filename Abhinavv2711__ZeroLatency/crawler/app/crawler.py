import asyncio
import os
import re
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Dict, List, Set, Tuple
from urllib.parse import urljoin, urlparse, urlunparse

from playwright.async_api import async_playwright, Page, Request, Response

SCREENSHOTS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "screenshots")


def _normalize_url(url: str) -> str:
    parsed = urlparse(url)
    path = parsed.path or "/"
    if path != "/" and path.endswith("/"):
        path = path[:-1]
    normalized = parsed._replace(fragment="", path=path)
    return urlunparse(normalized)


def _same_origin(a: str, b: str) -> bool:
    pa, pb = urlparse(a), urlparse(b)
    return (pa.scheme, pa.netloc) == (pb.scheme, pb.netloc)


def _route_from_url(url: str) -> str:
    p = urlparse(url)
    path = p.path or "/"
    if path != "/" and path.endswith("/"):
        path = path[:-1]
    return path + (f"?{p.query}" if p.query else "")


def _safe_name(text: str) -> str:
    return re.sub(r"[^a-zA-Z0-9._-]+", "_", text).strip("_")[:80] or "page"


@dataclass
class BugCollector:
    bugs: List[Dict[str, Any]] = field(default_factory=list)
    _seen: Set[Tuple[str, str]] = field(default_factory=set)

    def add(self, *, title: str, severity: str, bug_type: str, replay_steps: List[str], evidence_log: str, screenshot_path: str) -> None:
        key = (bug_type, title)
        if key in self._seen:
            return
        self._seen.add(key)
        bug_id = f"bug-{len(self.bugs) + 1}"
        self.bugs.append({
            "id": bug_id,
            "title": title,
            "severity": severity,
            "type": bug_type,
            "replay_steps": replay_steps,
            "evidence_log": evidence_log,
            "screenshot_path": screenshot_path,
            "status": "open",
        })


async def _extract_links_and_forms(page: Page, base_url: str) -> Tuple[List[str], List[str]]:
    data = await page.evaluate(
        """() => {
            const abs = (href) => {
                try { return new URL(href, window.location.href).toString(); } catch { return null; }
            };
            const links = Array.from(document.querySelectorAll('a[href]'))
                .map(a => abs(a.getAttribute('href')))
                .filter(Boolean);
            const forms = Array.from(document.querySelectorAll('form')).map(f => {
                const action = abs(f.getAttribute('action') || window.location.href);
                const method = (f.getAttribute('method') || 'GET').toUpperCase();
                const inputs = Array.from(f.querySelectorAll('input,textarea,select')).map(i => ({
                    name: i.getAttribute('name') || i.getAttribute('id') || i.tagName.toLowerCase(),
                    type: (i.getAttribute('type') || i.tagName.toLowerCase()).toLowerCase()
                }));
                return { action, method, inputs };
            });
            return { links, forms };
        }"""
    )
    links = []
    for href in data.get("links", []):
        if href and _same_origin(base_url, href) and href.startswith(("http://", "https://")):
            links.append(_normalize_url(href))
    forms = []
    for f in data.get("forms", []):
        action = f.get("action") or base_url
        method = f.get("method", "GET")
        inputs = f.get("inputs", [])
        desc = f"{method} { _route_from_url(action) } fields={[i.get('name') for i in inputs if i.get('name')]}"
        forms.append(desc)
    seen = set()
    uniq_forms = []
    for x in forms:
        if x not in seen:
            seen.add(x)
            uniq_forms.append(x)
    return list(dict.fromkeys(links)), uniq_forms


async def crawl_site(target_url: str, risk_checklist: List[Any]) -> Dict[str, Any]:
    os.makedirs(SCREENSHOTS_DIR, exist_ok=True)
    target_url = _normalize_url(target_url)
    origin = f"{urlparse(target_url).scheme}://{urlparse(target_url).netloc}"

    discovered_routes: List[str] = []
    seen_routes: Set[str] = set()
    discovered_forms: List[str] = []
    visited: Set[str] = set()
    queue: deque[str] = deque([target_url])
    bugs = BugCollector()
    max_pages = 3
    deadline = time.monotonic() + 15.0

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(ignore_https_errors=True)
        page = await context.new_page()

        console_errors: List[str] = []
        failed_requests: List[Dict[str, Any]] = []

        def on_console(msg):
            if msg.type in ("error", "assert"):
                console_errors.append(f"[{msg.type}] {msg.text}")

        def on_page_error(err):
            console_errors.append(f"[pageerror] {err}")

        def on_request_failed(req: Request):
            failure = req.failure
            failed_requests.append({
                "url": req.url,
                "method": req.method,
                "error": failure if isinstance(failure, str) else str(failure),
                "status": None,
            })

        def on_response(resp: Response):
            try:
                status = resp.status
            except Exception:
                return
            if status >= 400:
                failed_requests.append({
                    "url": resp.url,
                    "method": resp.request.method,
                    "error": f"HTTP {status}",
                    "status": status,
                })

        page.on("console", on_console)
        page.on("pageerror", on_page_error)
        page.on("requestfailed", on_request_failed)
        page.on("response", on_response)

        while queue and len(visited) < max_pages and time.monotonic() < deadline:
            url = queue.popleft()
            if url in visited:
                continue
            visited.add(url)
            route = _route_from_url(url)
            if route not in seen_routes:
                seen_routes.add(route)
                discovered_routes.append(route)

            console_errors.clear()
            failed_requests.clear()

            screenshot_name = f"route-{len(visited)}-{_safe_name(route)}.png"
            screenshot_abs = os.path.join(SCREENSHOTS_DIR, screenshot_name)
            screenshot_rel = f"/screenshots/{screenshot_name}"

            replay_steps = [
                f"Open {url}",
                "Wait for network idle and DOM content to load",
                "Observe console and network activity",
            ]

            nav_error = None
            try:
                resp = await page.goto(url, wait_until="domcontentloaded", timeout=15000)
                await page.wait_for_timeout(300)
                status = resp.status if resp else None
                if status and status >= 400:
                    bugs.add(
                        title=f"HTTP {status} on {route}",
                        severity="high" if status >= 500 else "medium",
                        bug_type="network",
                        replay_steps=replay_steps,
                        evidence_log=f"Navigation to {url} returned HTTP {status}.",
                        screenshot_path=screenshot_rel,
                    )
            except Exception as exc:
                nav_error = str(exc)
                bugs.add(
                    title=f"Navigation failure on {route}",
                    severity="high",
                    bug_type="ui",
                    replay_steps=replay_steps,
                    evidence_log=f"Failed to load {url}: {nav_error}",
                    screenshot_path=screenshot_rel,
                )

            try:
                await page.screenshot(path=screenshot_abs, full_page=True, timeout=5000)
            except Exception:
                try:
                    await page.screenshot(path=screenshot_abs, full_page=False, timeout=5000)
                except Exception:
                    screenshot_rel = f"/screenshots/{screenshot_name}"

            try:
                links, forms = await _extract_links_and_forms(page, origin)
                for fdesc in forms:
                    if fdesc not in discovered_forms:
                        discovered_forms.append(fdesc)
                for link in links:
                    if link not in visited and _same_origin(origin, link):
                        if len(visited) + len(queue) < max_pages * 3:
                            queue.append(link)
            except Exception:
                pass

            for msg in console_errors[:10]:
                sev = "high" if "pageerror" in msg.lower() or "uncaught" in msg.lower() else "medium"
                bugs.add(
                    title=f"Console error on {route}",
                    severity=sev,
                    bug_type="console",
                    replay_steps=replay_steps + ["Inspect browser console logs"],
                    evidence_log=msg,
                    screenshot_path=screenshot_rel,
                )

            for fr in failed_requests[:15]:
                status = fr.get("status")
                err = fr.get("error") or ""
                url_fr = fr.get("url", "")
                if status is not None and status < 400:
                    continue
                if status is None and not _same_origin(origin, url_fr):
                    continue
                if status is not None:
                    title = f"Network {status} on {route}"
                    severity = "critical" if status >= 500 else "medium"
                    evidence = f"{fr.get('method','GET')} {url_fr} -> HTTP {status}"
                else:
                    title = f"Request failed on {route}"
                    severity = "medium"
                    evidence = f"{fr.get('method','GET')} {url_fr} -> {err}"
                bugs.add(
                    title=title,
                    severity=severity,
                    bug_type="network",
                    replay_steps=replay_steps + [f"Observe failed request: {url_fr}"],
                    evidence_log=evidence,
                    screenshot_path=screenshot_rel,
                )

        await context.close()
        await browser.close()

    for fdesc in discovered_forms:
        m = re.search(r"\s(/[^ ]*)", fdesc)
        if m:
            r = m.group(1)
            if r not in seen_routes:
                seen_routes.add(r)
                discovered_routes.append(r)


    return {
        "discovered_routes": discovered_routes,
        "bugs": bugs.bugs,
    }
