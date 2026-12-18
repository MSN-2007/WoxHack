"""What a prompt should have said to prevent each kind of bug, and the lasting rule ("vaccine") for it.

Each constraint has words that show the prompt already said it. Missing ones become
"What your prompt didn't say".
"""
from __future__ import annotations

import re

C = lambda text, words: {"text": text, "words": re.compile(words, re.I)}  # noqa: E731

SERVER = C("Validate on the server, not only in the page", r"server|backend|api.{0,20}(check|validat|reject)")

CONSTRAINTS: dict[str, list[dict]] = {
    "NEG_MONEY": [C("Quantity must be at least 1", r"at least 1|minimum|min(imum)? (of )?1|positive|>= ?1|no negative|whole number"),
                  C("Totals can never be negative", r"never (be )?negative|can'?t be negative|non.?negative|positive"),
                  SERVER],
    "TOTAL_MISMATCH": [C("Never trust prices sent from the browser", r"(never|don'?t|do not) trust|ignore.{0,30}price|from the client"),
                       C("Always use the price stored on the server", r"database price|price from the (db|database|server|catalog)|server.?side price")],
    "DISCOUNT_EXCEEDS_SUBTOTAL": [C("A coupon can be used only once per order", r"once|single use|one time|only one"),
                                  C("A discount can't be more than the subtotal", r"exceed|more than the (sub)?total|cap|maximum discount")],
    "DUPLICATE_RECORD": [C("Disable the button after the first click", r"disable|double.?click|click(ed)? twice"),
                         C("Ignore repeat submits of the same order", r"idempot|duplicate|repeat|twice|only once")],
    "EMPTY_FORM_ACCEPTED": [C("Required fields must be checked on the server", r"required|mandatory|must (not )?be (filled|empty)"),
                            SERVER],
    "API_SERVER_ERROR": [C("Return a clear error (4xx) for bad input instead of crashing", r"4\d\d|error message|handle (bad|invalid|wrong)|validat|not found"),
                         C("Check that the item exists before using it", r"exist|not found|missing|404")],
    "SERVER_ERROR": [C("Limit the input length", r"max(imum)? length|limit|characters|too long"),
                     C("Handle errors without crashing the page", r"handle error|error handling|graceful|try|catch")],
    "JS_ERROR": [C("Handle empty or missing data before using it", r"empty|missing|null|undefined|no items")],
    "BROKEN_VALUE": [C("Validate numbers before calculating and showing them", r"validat|number|numeric|nan|limit|max")],
    "DEAD_LINK": [C("Every link must point to a page that exists", r"every link|link.{0,20}exist|broken link|404")],
    "BROKEN_ASSET": [C("Every image must point to a file that exists", r"image.{0,20}exist|missing image|placeholder|fallback")],
    "LEAKED_ERROR_DETAILS": [C("Never show error details or code locations to users", r"(never|don'?t|do not) (show|expose|leak)|stack ?trace|generic error|debug")],
    "PROMISE_BROKEN": [C("Use the same numbers the site promises (thresholds, limits) in the code", r"same|match|banner|promise|threshold|above ₹|free delivery")],
    "HTML_INJECTION": [C("Escape anything users type before showing it", r"escape|sanitiz|xss|inject")],
}

VACCINES: dict[str, str] = {
    "NEG_MONEY": "Quantities and amounts must be whole numbers of at least 1, checked on the server; totals can never be negative.",
    "TOTAL_MISMATCH": "Never trust prices or totals sent from the browser. Always read prices from the database on the server.",
    "DISCOUNT_EXCEEDS_SUBTOTAL": "A coupon can be applied once per order, and a discount can never exceed the subtotal.",
    "DUPLICATE_RECORD": "Make every submit safe to repeat: disable the button after the first click and ignore duplicate requests on the server.",
    "EMPTY_FORM_ACCEPTED": "Check every required field on the server, not only in the page.",
    "API_SERVER_ERROR": "API endpoints must answer bad or unknown input with a clear 4xx error, never a crash.",
    "SERVER_ERROR": "Limit the length of every text input and handle errors without crashing the page.",
    "JS_ERROR": "Handle empty or missing data before using it in page scripts.",
    "BROKEN_VALUE": "Validate numbers before calculating or showing them, so the page never shows NaN or Infinity.",
    "DEAD_LINK": "Only link to pages that exist; remove or build any page a link points to.",
    "BROKEN_ASSET": "Only reference images and files that exist in the project.",
    "LEAKED_ERROR_DETAILS": "Never show stack traces, SQL errors or file paths to users; log them and show a plain message.",
    "HTML_INJECTION": "Escape everything users type before putting it on a page.",
    "PROMISE_BROKEN": "Keep promises on the site (free-delivery thresholds, limits) and the code in one shared setting, so they always match.",
}

# Topics for the risk scan: words that mark a prompt as touching it, and words that show it set limits.
TOPICS = {
    "Money": (r"price|cart|total|checkout|payment|pay\b|coupon|discount|refund|order|₹|\$|amount|quantity|qty",
              r"minimum|maximum|at least|positive|validat|server.?side|never negative|limit|cap\b|whole number|trust"),
    "Accounts": (r"log.?in|sign.?up|password|account|\buser|auth|register",
                 r"required|validat|hash|only logged|permission|rate.?limit|unique"),
    "Data changes": (r"delete|update|edit|admin|upload|remove",
                     r"confirm|only the owner|permission|admin only|authori"),
    "Forms": (r"\bform|input|field|submit|textarea|review|comment",
              r"required|validat|reject|length|format|escape|sanitiz"),
}
