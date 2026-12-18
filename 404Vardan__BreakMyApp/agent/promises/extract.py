"""Turn sentences like "Free delivery on orders above ₹999" into contracts the agent can test.

Only promises with clear numbers and simple conditions are understood. Anything else that sounds like
a promise is listed as "couldn't test", never guessed.
"""
from __future__ import annotations

import re

MONEY = r"(?:₹|Rs\.?\s?|INR\s?|\$|€|£)\s?([\d,]+)"
PATTERNS = [
    ("free_delivery", re.compile(rf"free (?:delivery|shipping)[^.\n]{{0,40}}?(?:above|over|on orders (?:above|over)|for orders (?:above|over)|orders? (?:above|over)|from)\s*{MONEY}", re.I)),
    ("max_per_order", re.compile(r"(?:max(?:imum)?|limit(?:ed to)?|up to)\s*(\d{1,3})\s*(?:per (?:order|customer)|items? per order)", re.I)),
    ("min_order", re.compile(rf"minimum order(?: value)?(?: of| is)?\s*{MONEY}", re.I)),
    ("max_discount", re.compile(r"(?:up to|maximum discount(?: of)?)\s*(\d{1,2})\s*%\s*off", re.I)),
]
UNTESTABLE = re.compile(r"[^.\n]*\b(refund|return|replace|deliver(?:ed|y)?|ship(?:ped|s)?|dispatch)\w*\b[^.\n]*\b(\d+)\s*(day|hour|business day)s?\b[^.\n]*", re.I)
TESTABLE_KINDS = {"free_delivery", "max_per_order"}


def sentence(text: str, start: int, end: int) -> str:
    left = max(text.rfind(".", 0, start), text.rfind("\n", 0, start)) + 1
    right_dot, right_nl = text.find(".", end), text.find("\n", end)
    right = min([r for r in (right_dot, right_nl) if r != -1] or [len(text)])
    return re.sub(r"\s+", " ", text[left:right]).strip()[:200]


def find(pages: dict[str, str]) -> list[dict]:
    """pages: route -> visible text. Returns one contract per distinct promise."""
    found: dict[tuple, dict] = {}
    for route, text in pages.items():
        for kind, pattern in PATTERNS:
            for m in pattern.finditer(text or ""):
                value = int(m.group(1).replace(",", ""))
                key = (kind, value)
                if key not in found:
                    found[key] = {"id": f"P{len(found) + 1}", "kind": kind, "value": value,
                                  "quote": sentence(text, m.start(), m.end()), "page": route,
                                  "testable": kind in TESTABLE_KINDS, "status": "found"}
        for m in UNTESTABLE.finditer(text or ""):
            key = ("time", m.group(0).strip()[:60].lower())
            if key not in found:
                found[key] = {"id": f"P{len(found) + 1}", "kind": "time", "value": int(m.group(2)),
                              "quote": re.sub(r"\s+", " ", m.group(0)).strip()[:200], "page": route,
                              "testable": False, "status": "untested",
                              "reason": "Promises about time can't be checked in a short test"}
    for p in found.values():
        if not p["testable"] and p["status"] == "found":
            p.update(status="untested", reason="We only test delivery thresholds and quantity limits so far")
    return list(found.values())


def describe(p: dict) -> str:
    return {"free_delivery": f"Orders of ₹{p['value']:,} or more get free delivery",
            "max_per_order": f"No more than {p['value']} of an item per order",
            "min_order": f"Orders below ₹{p['value']:,} can't be placed",
            "max_discount": f"Discounts never exceed {p['value']}%"}.get(p["kind"], p["quote"])
