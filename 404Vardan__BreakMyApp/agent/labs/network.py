"""Slow or no internet: load pages on a slow mobile connection, then try them offline."""
from __future__ import annotations

import time
from urllib.parse import urljoin

from . import new_context

SLOW = {"offline": False, "downloadThroughput": 400 * 1024 / 8, "uploadThroughput": 400 * 1024 / 8, "latency": 400}
SLOW_LIMIT = 6.0


def run(browser, base, paths, policy):
    findings, timings = [], []
    ctx = new_context(browser, policy, viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    try:
        cdp = ctx.new_cdp_session(page)
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions", SLOW)
        for path in paths[:5]:
            start = time.monotonic()
            try:
                page.goto(urljoin(base, path), wait_until="load", timeout=30000)
                took = time.monotonic() - start
            except Exception:
                took = 30.0
            timings.append(took)
            if took > SLOW_LIMIT:
                findings.append({"severity": "medium", "page": path, "what": "Very slow on a slow mobile connection",
                                 "detail": f"Took {took:.1f} s to load (400 kbps, 400 ms delay)."})
        # offline: what does a visitor see if the connection drops mid-visit?
        page.goto(urljoin(base, paths[0] if paths else "/"), wait_until="load")
        ctx.set_offline(True)
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        buttons = page.locator("button:visible")
        if buttons.count():
            try:
                buttons.first.click(timeout=3000)
                page.wait_for_timeout(1200)
            except Exception:
                pass
        if errors:
            findings.append({"severity": "low", "page": paths[0] if paths else "/", "what": "Page breaks when the connection drops",
                             "detail": f"Clicking while offline threw: {errors[0][:120]}"})
        ctx.set_offline(False)
    finally:
        ctx.close()
    avg = sum(timings) / len(timings) if timings else 0
    return findings, f"{len(timings)} pages on a slow connection (average {avg:.1f} s), then one offline click"
