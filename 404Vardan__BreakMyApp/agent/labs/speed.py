"""Speed: how long each page and each request takes, slowest first."""
from __future__ import annotations

from urllib.parse import urljoin, urlparse

from . import new_context

PAGE_SLOW, REQUEST_SLOW = 3.0, 1.0


def run(browser, base, paths, policy):
    findings, rows = [], []
    ctx = new_context(browser, policy, viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    requests: list[tuple[str, float]] = []
    page.on("requestfinished", lambda r: requests.append((f"{r.method} {urlparse(r.url).path}", r.timing.get("responseEnd", 0) / 1000)))
    try:
        for path in paths:
            page.goto(urljoin(base, path), wait_until="load")
            t = page.evaluate("() => { const n = performance.getEntriesByType('navigation')[0]; return n ? {load: n.loadEventEnd / 1000, bytes: n.transferSize} : null }")
            if not t:
                continue
            rows.append((path, t["load"]))
            if t["load"] > PAGE_SLOW:
                findings.append({"severity": "medium", "page": path, "what": f"Slow page: {t['load']:.1f} s to load", "detail": ""})
    finally:
        ctx.close()
    slow = sorted({k: v for k, v in requests}.items(), key=lambda kv: -kv[1])
    for req, secs in slow[:5]:
        if secs > REQUEST_SLOW:
            findings.append({"severity": "low", "page": req.split(" ", 1)[1], "what": f"Slow request: {req} took {secs:.1f} s", "detail": ""})
    rows.sort(key=lambda r: -r[1])
    table = [{"severity": "info", "page": p, "what": f"{s:.2f} s", "detail": "page load"} for p, s in rows]
    avg = sum(s for _, s in rows) / len(rows) if rows else 0
    return findings + table, f"{len(rows)} pages timed (average {avg:.2f} s), {len(requests)} requests"
