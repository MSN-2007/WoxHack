"""Security basics: safe cookie settings and protective headers. Read-only: nothing is attacked here."""
from __future__ import annotations

from urllib.parse import urljoin, urlparse

from . import new_context

HEADERS = {
    "content-security-policy": ("medium", "No Content-Security-Policy header", "Limits what scripts can run if someone injects HTML."),
    "x-frame-options": ("low", "No X-Frame-Options header", "Other sites can show this page inside a frame (clickjacking)."),
    "x-content-type-options": ("low", "No X-Content-Type-Options header", "Browsers may guess file types."),
    "referrer-policy": ("low", "No Referrer-Policy header", "Full page addresses may leak to other sites."),
}


def run(browser, base, paths, policy):
    findings = []
    https = urlparse(base).scheme == "https"
    ctx = new_context(browser, policy, viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    try:
        resp = page.goto(urljoin(base, paths[0] if paths else "/"), wait_until="load")
        headers = {k.lower(): v for k, v in (resp.headers if resp else {}).items()}
        for key, (sev, what, why) in HEADERS.items():
            if key == "x-frame-options" and "frame-ancestors" in headers.get("content-security-policy", ""):
                continue
            if key not in headers:
                findings.append({"severity": sev, "page": "/", "what": what, "detail": why})
        if https and "strict-transport-security" not in headers:
            findings.append({"severity": "medium", "page": "/", "what": "No Strict-Transport-Security header",
                             "detail": "Browsers may still try plain http."})
        server = headers.get("server", "") + " " + headers.get("x-powered-by", "")
        if any(ch.isdigit() for ch in server):
            findings.append({"severity": "low", "page": "/", "what": "Server software and version are public",
                             "detail": server.strip()})
        for path in paths[1:]:
            page.goto(urljoin(base, path), wait_until="load")
        for c in ctx.cookies():
            problems = [p for p, bad in (("not HttpOnly (scripts can read it)", not c.get("httpOnly")),
                                         ("not Secure", https and not c.get("secure")),
                                         ("no SameSite", c.get("sameSite") in (None, "None") and not c.get("secure")))
                        if bad]
            if problems:
                findings.append({"severity": "medium" if "session" in c["name"].lower() or c["name"].lower() in ("sid", "token") else "low",
                                 "page": "cookies", "what": f"Cookie \u201c{c['name']}\u201d is {', '.join(problems)}", "detail": ""})
    finally:
        ctx.close()
    if not https:
        findings.append({"severity": "info", "page": "/", "what": "Tested over plain http", "detail": "Use https in production."})
    return findings, f"Headers and cookies on {len(paths)} pages (read-only, nothing attacked)"
