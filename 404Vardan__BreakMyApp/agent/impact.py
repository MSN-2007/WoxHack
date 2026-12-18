"""₹ impact: what a bug means for the business, written only from values the agent observed.

Never invents traffic, conversion or loss estimates.
"""
from __future__ import annotations

import re


def _rupees(value) -> str:
    if isinstance(value, str):
        value = value.replace("₹", "").replace(",", "").strip()
    try:
        number = float(value)
    except (TypeError, ValueError):
        return f"₹{value}"
    sign = "-" if number < 0 else ""
    number = abs(number)
    text = f"{number:,.0f}" if number == int(number) else f"{number:,.2f}"
    return f"₹{sign}{text}"


def _amount_text(raw: str) -> str:
    """'₹-7,495' or '-₹7,495' as written on the page, tidied to '₹-7,495'."""
    digits = re.sub(r"[^\d.,]", "", raw or "")
    return f"₹-{digits}" if digits else raw


def impact(rule: str, data: dict, attack_meta: dict | None = None) -> str:
    d = data or {}
    if rule == "PROMISE_BROKEN":
        if d.get("kind") == "free_delivery":
            return (f"Customers who order {_rupees(d.get('subtotal'))} are charged {_rupees(d.get('fee'))} delivery "
                    f"your own banner says is free. That's a broken promise on every such order.")
        return "The shop doesn't do what its own pages promise customers."
    if rule == "NEG_MONEY":
        return (f"A customer can check out with a total of {_amount_text(d.get('amount', ''))}, "
                f"so the shop would owe them money.")
    if rule == "TOTAL_MISMATCH":
        listed, charged = d.get("catalogue_price"), d.get("charged_price")
        if isinstance(listed, (int, float)) and isinstance(charged, (int, float)):
            diff = listed - charged
            if diff > 0:
                return (f"A {_rupees(listed)} item can be bought for {_rupees(charged)}. "
                        f"That's {_rupees(diff)} lost on every order.")
            return (f"A {_rupees(listed)} item was charged {_rupees(charged)}. "
                    f"Customers can be overcharged by {_rupees(-diff)} on every order.")
        return "The cart charges a price the shop never set."
    if rule == "DISCOUNT_EXCEEDS_SUBTOTAL":
        return (f"Discounts can exceed the order value: {_rupees(d.get('discount'))} off a "
                f"{_rupees(d.get('subtotal'))} order.")
    if rule == "DUPLICATE_RECORD":
        n = d.get("created", 2)
        return f"One click created {n} orders. Customers may be charged {n} times."
    if rule in ("SERVER_ERROR", "API_SERVER_ERROR", "JS_ERROR"):
        return "Customers who do this see an error instead of the page."
    if rule == "EMPTY_FORM_ACCEPTED":
        return "Accounts can be created with no name or email, so you can't contact these users."
    if rule in ("DEAD_LINK", "BROKEN_ASSET"):
        return "Visitors hit a broken page or missing image here."
    if rule == "BROKEN_VALUE":
        return f'Customers see "{d.get("value", "NaN")}" instead of a real amount.'
    if rule == "HTML_INJECTION":
        return "Anyone can put their own HTML on this page, so visitors can be shown fake content or links."
    return "Customers can run into this problem."
