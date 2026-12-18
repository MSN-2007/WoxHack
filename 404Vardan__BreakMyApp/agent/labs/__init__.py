"""Extra checks ("labs") run after the main test: phones, slow internet, accessibility, speed and security basics.

Lab findings are measurements and plain checks, listed separately from proven bugs. They don't change
the health score, and none of them goes through the 2/2 replay, so they are labelled "to review".
"""
from __future__ import annotations

from typing import Callable

from playwright.sync_api import Browser

from ..config import AGENT_HEADER
from ..policy import Policy

LABS = {
    "device": "Phones and tablets",
    "network": "Slow or no internet",
    "accessibility": "Accessibility",
    "speed": "Speed",
    "security": "Security basics",
}
MAX_PAGES = 8


def pick_pages(pages: dict) -> list[str]:
    """The most useful pages to check: ones that loaded, simplest paths first, no templates."""
    ok = [p for p, f in pages.items() if isinstance(f, dict) and (f.get("status") or 200) < 400 and "{" not in p]
    return sorted(ok, key=lambda p: (p.count("/"), len(p)))[:MAX_PAGES]


def new_context(browser: Browser, policy: Policy | None, **kwargs):
    context = browser.new_context(extra_http_headers=AGENT_HEADER, **kwargs)
    context.set_default_timeout(15000)
    if policy is not None:
        context.route("**/*", lambda route: route.continue_() if policy.allows(route.request.url) else route.abort())
    return context


def run_labs(browser: Browser, base: str, pages: dict, policy: Policy, wanted: list[str],
             say: Callable[[str], None] = lambda s: None) -> list[dict]:
    from . import accessibility, device, network, security, speed
    modules = {"device": device, "network": network, "accessibility": accessibility, "speed": speed,
               "security": security}
    paths = pick_pages(pages)
    results = []
    for lab in wanted:
        if lab not in modules:
            continue
        say(f"Extra check: {LABS[lab]} on {len(paths)} pages")
        try:
            findings, summary = modules[lab].run(browser, base, paths, policy)
            results.append({"id": lab, "name": LABS[lab], "summary": summary, "findings": findings[:40],
                            "pages": paths})
        except Exception as exc:  # one broken lab never stops the report
            results.append({"id": lab, "name": LABS[lab], "summary": f"Couldn't finish: {exc}", "findings": [],
                            "pages": paths, "error": True})
    return results
