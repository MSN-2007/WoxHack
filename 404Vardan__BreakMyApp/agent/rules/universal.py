"""Rules that hold for any web app."""
from __future__ import annotations

import re

from ..models import Attack, Violation
from ..runner import Outcome
from ..util import match_endpoint, route_template, short

BROKEN_WORDS = re.compile(r"(?<![\w-])(NaN|undefined|null|Infinity|\[object Object\])(?![\w-])")

# Signs that an error message exposes the app's insides (code location, stack, database).
LEAK_PATTERNS = re.compile(
    r"Traceback \(most recent call last\)"                  # Python
    r"|File \"[^\"]+\.py\", line \d+"                         # Python frame
    r"|\bat [\w$.<>]+ \(?[^\s()]+\.(?:js|ts|jsx|tsx|mjs):\d+:\d+"  # JavaScript stack frame
    r"|\bat [\w$.]+\([\w]+\.java:\d+\)"                      # Java stack frame
    r"|(?:Fatal error|Warning|Parse error):.{0,200}? in \S+\.php on line \d+"  # PHP
    r"|You have an error in your SQL syntax"                 # MySQL
    r"|SQLSTATE\[\w+\]"                                      # PDO
    r"|sqlite3\.\w*Error|psycopg2?\.errors\.|ORA-\d{5}"       # SQLite, Postgres, Oracle
    r"|Microsoft OLE DB Provider|Unclosed quotation mark after the character string",
    re.S)


def leaked_detail(text) -> str | None:
    if not text:
        return None
    if not isinstance(text, str):
        text = str(text)
    m = LEAK_PATTERNS.search(text)
    return short(m.group(0), 70) if m else None


def broken_values(text: str) -> set[str]:
    return set(BROKEN_WORDS.findall(text or ""))


def check(attack: Attack, out: Outcome, ctx: dict) -> list[Violation]:
    found: list[Violation] = []
    templates = ctx.get("endpoint_templates", [])
    baseline = ctx.get("baseline", {})

    for snap in out.snaps:
        if snap.status in (404, 410):
            found.append(Violation("DEAD_LINK", snap.route, None, f"{snap.path} answered HTTP {snap.status}",
                                   {"status": snap.status, "path": snap.path}, snap.step))
        if snap.status and snap.status >= 500:
            found.append(Violation("SERVER_ERROR", snap.route, attack.field,
                                   f"{snap.path} answered HTTP {snap.status}",
                                   {"status": snap.status, "path": snap.path}, snap.step))
        new_words = broken_values(snap.text) - broken_values(baseline.get(snap.route, ""))
        if new_words and not (snap.status and snap.status >= 400):
            word = sorted(new_words)[0]
            found.append(Violation("BROKEN_VALUE", snap.route, attack.field,
                                   f'{snap.path} shows "{word}" where a real value should be',
                                   {"value": word, "path": snap.path}, snap.step))
        leak = leaked_detail(snap.text)
        if leak and not leaked_detail(baseline.get(snap.route, "")):
            found.append(Violation("LEAKED_ERROR_DETAILS", snap.route, attack.field,
                                   f'{snap.path} shows internal error details to users: "{leak}"',
                                   {"leak": leak, "path": snap.path}, snap.step))
        if snap.probe:
            found.append(Violation("HTML_INJECTION", snap.route, attack.field,
                                   f"Typed HTML was rendered as a live element on {snap.path}",
                                   {"path": snap.path}, snap.step))

    for call in out.api + out.requests:
        if call["status"] >= 500:
            endpoint = match_endpoint(call["method"], call["path"], templates)
            body = call.get("body")
            detail = f" · response: {short(body, 80)}" if body else ""
            found.append(Violation("API_SERVER_ERROR", endpoint, attack.field,
                                   f"{call['method']} {call['path']} answered HTTP {call['status']}{detail}",
                                   {"status": call["status"], "request": call.get("json"), "response": body,
                                    "method": call["method"], "path": call["path"]}, call["step"]))

        leak = leaked_detail(call.get("body"))
        if leak:
            endpoint = match_endpoint(call["method"], call["path"], templates)
            found.append(Violation("LEAKED_ERROR_DETAILS", endpoint, attack.field,
                                   f'{call["method"]} {call["path"]} returns internal error details: "{leak}"',
                                   {"leak": leak, "method": call["method"], "path": call["path"],
                                    "status": call["status"]}, call["step"]))

    for asset in out.failed_assets:
        found.append(Violation("BROKEN_ASSET", route_template(asset["page"]), asset["path"],
                               f"{asset['path']} on {asset['page']} answered HTTP {asset['status']}",
                               {"asset": asset["path"], "status": asset["status"], "path": asset["page"]},
                               asset["step"]))

    for err in out.page_errors:
        found.append(Violation("JS_ERROR", route_template(err["path"]), None,
                               f"Uncaught error on {err['path']}: {err['message']}",
                               {"message": err["message"], "path": err["path"]}, err["step"]))
    return found
