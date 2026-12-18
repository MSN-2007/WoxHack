"""Promise tester: builds carts just at and above each promised threshold and reads what the app charges."""
from __future__ import annotations

import re

from ..models import AppModel, Attack

ID_FIELD = re.compile(r"^(product_?id|item_?id|sku|pid|id)$", re.I)
QTY_FIELD = re.compile(r"^(quantity|qty|count|amount)$", re.I)


def _cart_endpoint(model: AppModel) -> tuple[dict, str, str] | None:
    for e in model.endpoints:
        if e["method"] == "POST" and re.search(r"cart|basket|bag", e["path"], re.I) and "coupon" not in e["path"]:
            props = e.get("props") or {}
            pid = next((k for k in props if ID_FIELD.match(k)), None)
            qty = next((k for k in props if QTY_FIELD.match(k)), None)
            if pid and qty:
                return e, pid, qty
    return None


def _baskets(prices: dict, target: int) -> list[tuple[int, int, int]]:
    """(product id, quantity, subtotal) for the smallest cart at or above the threshold and the largest below it."""
    options = sorted((price * q, pid, q) for pid, price in prices.items() for q in range(1, 6))
    above = next((o for o in options if o[0] >= target), None)
    below = max((o for o in options if o[0] < target), default=None)
    return [(o[1], o[2], o[0]) for o in (above, below) if o]


def plan(model: AppModel, promises: list[dict], catalogue: list | None) -> list[Attack]:
    found = _cart_endpoint(model)
    if not found or not isinstance(catalogue, list):
        return []
    endpoint, pid_field, qty_field = found
    prices = {p.get("id"): p.get("price") for p in catalogue
              if isinstance(p, dict) and isinstance(p.get("price"), (int, float)) and p.get("price") > 0}
    attacks = []
    for promise in promises:
        if not promise["testable"]:
            continue
        if promise["kind"] == "free_delivery":
            cases = [(pid, q, sub, f"a ₹{sub:,} order") for pid, q, sub in _baskets(prices, promise["value"])]
        elif promise["kind"] == "max_per_order":
            pid = next(iter(prices), None)
            cases = [(pid, promise["value"] + 1, None, f"{promise['value'] + 1} of one item")] if pid is not None else []
        else:
            continue
        for pid, qty, _, label in cases:
            steps = [{"kind": "api", "method": "POST", "path": endpoint["path"], "json": {pid_field: pid, qty_field: qty},
                      "narration": f"Testing the promise \u201c{promise['quote'][:70]}\u201d with {label}"},
                     {"kind": "json", "name": "cart", "path": model.cart_path}] if model.cart_path else []
            if not steps:
                continue
            for page in model.state_pages[:1]:
                steps.append({"kind": "inspect", "path": page, "narration": f"Read what {page} charges"})
            attacks.append(Attack("promise", "promise", page if (page := (model.state_pages or ["/"])[0]) else "/",
                                  None, steps[0]["narration"], steps,
                                  {"promise": promise, "case": label, "route": model.state_pages[0] if model.state_pages else "/"}))
    return attacks
