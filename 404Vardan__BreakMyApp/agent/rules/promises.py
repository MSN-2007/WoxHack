"""PROMISE_BROKEN: the app breaks a promise written on its own pages (Promise Checker)."""
from __future__ import annotations

import re

from ..models import Attack, Violation
from ..runner import Outcome

FEE_KEYS = ("delivery", "delivery_fee", "shipping", "shipping_fee", "delivery_charge")
SUB_KEYS = ("subtotal", "sub_total", "items_total")
FEE_TEXT = re.compile(r"(?:Delivery|Shipping)[^\n₹$]{0,25}?(?:₹|\$)\s*([\d,]+)", re.I)
SUB_TEXT = re.compile(r"Subtotal[^\n₹$]{0,25}?(?:₹|\$)\s*([\d,]+)", re.I)


def _num(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return v
    if isinstance(v, str) and re.fullmatch(r"[\d,]+(\.\d+)?", v.strip()):
        return float(v.replace(",", ""))
    return None


def _read(cart, text: str, keys: tuple, pattern: re.Pattern):
    if isinstance(cart, dict):
        for k in keys:
            if (n := _num(cart.get(k))) is not None:
                return n
    m = pattern.search(text or "")
    if m:
        return float(m.group(1).replace(",", ""))
    if pattern is FEE_TEXT and re.search(r"(Delivery|Shipping)[^\n]{0,20}\bfree\b", text or "", re.I):
        return 0
    return None


def check(attack: Attack, out: Outcome, ctx: dict) -> list[Violation]:
    promise = attack.meta.get("promise")
    if attack.kind != "promise" or not promise:
        return []
    cart = out.json.get("cart")
    text = "\n".join(s.text for s in out.snaps)
    where = attack.meta.get("route", attack.target)
    if promise["kind"] == "free_delivery":
        subtotal = _read(cart, text, SUB_KEYS, SUB_TEXT)
        fee = _read(cart, text, FEE_KEYS, FEE_TEXT)
        if subtotal is not None and fee is not None and subtotal >= promise["value"] and fee > 0:
            return [Violation("PROMISE_BROKEN", where, None,
                              f"An order of ₹{subtotal:,.0f} was charged ₹{fee:,.0f} delivery",
                              {"promise": promise["quote"], "promise_page": promise["page"], "kind": promise["kind"],
                               "threshold": promise["value"], "subtotal": subtotal, "fee": fee}, None)]
    if promise["kind"] == "max_per_order":
        accepted = [c for c in out.api if c.get("status", 500) < 400]
        if accepted and isinstance(cart, dict):
            qty = max((_num(i.get("quantity", i.get("qty"))) or 0 for i in cart.get("items", []) if isinstance(i, dict)), default=0)
            if qty > promise["value"]:
                return [Violation("PROMISE_BROKEN", where, None,
                                  f"{qty:.0f} of one item were accepted",
                                  {"promise": promise["quote"], "promise_page": promise["page"], "kind": promise["kind"],
                                   "limit": promise["value"], "quantity": qty}, None)]
    return []
