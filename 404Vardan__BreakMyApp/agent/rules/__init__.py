"""The rules engine: the only thing that can turn an observation into a bug.

Rules are fixed, deterministic checks that describe something wrong in any app
(negative money, a crash, a dead link). The LLM never takes part. Each rule returns
Violations; the Verifier then replays the steps to prove them 2 out of 2 times.
"""
from __future__ import annotations

from ..models import Attack, Violation
from ..runner import Outcome
from . import commerce, forms, promises, universal

RULES = {
    # universal
    "SERVER_ERROR": {"severity": "high", "pack": "universal",
                     "definition": "A page answers with a server error (HTTP 500 or above)."},
    "API_SERVER_ERROR": {"severity": "high", "pack": "universal",
                         "definition": "The API crashes (HTTP 500 or above) on input it should reject."},
    "JS_ERROR": {"severity": "high", "pack": "universal",
                 "definition": "The page throws an uncaught JavaScript error."},
    "DEAD_LINK": {"severity": "medium", "pack": "universal",
                  "definition": "A link on the site leads to a page that doesn't exist (404 or 410)."},
    "BROKEN_ASSET": {"severity": "low", "pack": "universal",
                     "definition": "An image or file on the page is missing."},
    "BROKEN_VALUE": {"severity": "medium", "pack": "universal",
                     "definition": "The page shows NaN, undefined, null, Infinity or [object Object] to the user."},
    "LEAKED_ERROR_DETAILS": {"severity": "high", "pack": "universal",
                             "definition": "An error shows users internal details: a stack trace, a code file and line, or a raw database error."},
    "HTML_INJECTION": {"severity": "high", "pack": "universal",
                       "definition": "Text typed by a user is shown as live HTML."},
    # commerce
    "NEG_MONEY": {"severity": "critical", "pack": "commerce",
                  "definition": "An amount of money on the page is below zero."},
    "DISCOUNT_EXCEEDS_SUBTOTAL": {"severity": "critical", "pack": "commerce",
                                  "definition": "The discount is larger than the order's subtotal."},
    "TOTAL_MISMATCH": {"severity": "critical", "pack": "commerce",
                       "definition": "The cart charges a different price from the catalogue."},
    "DUPLICATE_RECORD": {"severity": "high", "pack": "commerce",
                         "definition": "One action creates more than one record."},
    # promises the app makes on its own pages
    "PROMISE_BROKEN": {"severity": "high", "pack": "promises",
                       "definition": "The app breaks a promise written on its own pages, such as a free-delivery threshold."},
    # forms
    "EMPTY_FORM_ACCEPTED": {"severity": "medium", "pack": "forms",
                            "definition": "A form with required fields is accepted with every field empty."},
}

SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def evaluate(attack: Attack, out: Outcome, ctx: dict) -> list[Violation]:
    """Run every rule that applies to this outcome. ctx comes from AppModel.rule_context()."""
    found = universal.check(attack, out, ctx)
    if ctx.get("commerce"):
        found += commerce.check(attack, out, ctx)
    found += forms.check(attack, out, ctx)
    found += promises.check(attack, out, ctx)
    unique: dict[str, Violation] = {}
    for v in found:
        unique.setdefault(v.signature, v)
    return list(unique.values())
