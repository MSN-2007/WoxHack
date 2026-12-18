"""Rules for apps with prices, carts and orders. Switched on when the Scout finds a shop."""
from __future__ import annotations

import re

from ..models import Attack, Violation
from ..runner import Outcome

CURRENCY = r"(?:₹|Rs\.?|INR|\$|€|£)"
# "₹-7,495" or "-₹7,495": the minus touches the symbol, so "Total - ₹500" is not flagged.
NEGATIVE_MONEY = re.compile(rf"{CURRENCY}\s*[-−]\s*\d[\d,]*(?:\.\d+)?|(?<![\w-])[-−]{CURRENCY}\s*\d[\d,]*(?:\.\d+)?")
NEGATIVE_MONEY_JS = rf"{CURRENCY}\s*[-−]\s*\d|(?<![\w-])[-−]{CURRENCY}\s*\d"
AMOUNT = rf"{CURRENCY}\s*([\d,]+(?:\.\d+)?)"
SUBTOTAL = re.compile(rf"Subtotal[^\n₹$€£]*?{AMOUNT}", re.I)
DISCOUNT = re.compile(rf"Discount[^\n₹$€£]*?[-−]?\s*{AMOUNT}", re.I)


def negative_money(text: str) -> str | None:
    match = NEGATIVE_MONEY.search(text or "")
    return match.group(0) if match else None


def _number(text: str) -> float:
    return float(text.replace(",", ""))


def _items(cart) -> list:
    if isinstance(cart, dict):
        for key in ("items", "lines", "products"):
            if isinstance(cart.get(key), list):
                return cart[key]
    return cart if isinstance(cart, list) else []


def check(attack: Attack, out: Outcome, ctx: dict) -> list[Violation]:
    found: list[Violation] = []
    baseline = ctx.get("baseline", {})

    for snap in out.snaps:
        if snap.status and snap.status >= 400:
            continue
        hit = negative_money(snap.text)
        if hit and not negative_money(baseline.get(snap.route, "")):
            found.append(Violation("NEG_MONEY", snap.route, attack.field, f'{snap.path} shows "{hit}"',
                                   {"amount": hit, "path": snap.path}, snap.step))
        sub, disc = SUBTOTAL.search(snap.text), DISCOUNT.search(snap.text)
        if sub and disc and _number(disc.group(1)) > _number(sub.group(1)):
            found.append(Violation("DISCOUNT_EXCEEDS_SUBTOTAL", snap.route, attack.field,
                                   f"Discount ₹{disc.group(1)} is larger than the subtotal ₹{sub.group(1)}",
                                   {"discount": disc.group(1), "subtotal": sub.group(1), "path": snap.path}, snap.step))

    catalogue, cart = out.json.get("catalogue"), out.json.get("cart")
    if isinstance(catalogue, list) and cart is not None:
        prices = {p.get("id"): p.get("price") for p in catalogue if isinstance(p, dict)}
        for line in _items(cart):
            if not isinstance(line, dict):
                continue
            pid = line.get("product_id", line.get("id"))
            charged, listed = line.get("price"), prices.get(pid)
            if isinstance(charged, (int, float)) and isinstance(listed, (int, float)) and charged != listed:
                found.append(Violation("TOTAL_MISMATCH", attack.target, attack.field,
                                       f"{line.get('name', f'Product {pid}')} costs ₹{listed:,} in the catalogue "
                                       f"but the cart charges ₹{charged:,}",
                                       {"catalogue_price": listed, "charged_price": charged, "product": line.get("name")},
                                       None))
                break

    for path, counts in out.counts.items():
        if len(counts) >= 2 and None not in counts[:2] and counts[1] - counts[0] > 1:
            found.append(Violation("DUPLICATE_RECORD", attack.meta.get("route", attack.target), attack.field,
                                   f"One {attack.meta.get('action', 'submit')} added {counts[1] - counts[0]} records to {path}",
                                   {"before": counts[0], "after": counts[1], "created": counts[1] - counts[0],
                                    "path": path}, None))
    return found
