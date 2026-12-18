"""Building blocks the attackers share: sensible form values, fill steps and what to inspect afterwards."""
from __future__ import annotations

import re

from ..models import AppModel


def default_value(field: dict) -> str:
    """A believable valid value for a field, so only the attacked field is unusual."""
    kind = field["type"]
    words = f"{field['name']} {field['label']}".lower()
    if re.search(r"coupon|promo|voucher", words):
        return ""
    if kind == "email" or "email" in words:
        return "test@example.com"
    if kind == "tel" or re.search(r"phone|mobile", words):
        return "9876543210"
    if kind == "password" or "password" in words:
        return "Passw0rd!23"
    if kind == "number":
        return field.get("value") or field.get("min") or "1"
    if kind == "search" or "search" in words:
        return "watch"
    if re.search(r"pin|zip|postal|postcode", words):
        return "500001"
    if re.search(r"address|street", words):
        return "12 MG Road, Hyderabad"
    if re.search(r"name", words):
        return "Test User"
    if kind == "textarea":
        return "Works well and arrived on time."
    return "test"


def fill_steps(form: dict, overrides: dict | None = None, *, empty: bool = False) -> list[dict]:
    overrides = overrides or {}
    steps = []
    for f in form["fields"]:
        if empty:
            value = ""
        elif f["name"] in overrides:
            value = overrides[f["name"]]
        else:
            value = default_value(f)
            if value == "" and f["type"] != "number":
                continue
        steps.append({"kind": "fill", "locator": f["locator"], "value": value, "field": f["name"], "label": f["label"]})
    return steps


def submit_step(form: dict, kind: str = "click", narration: str | None = None) -> dict:
    return {"kind": kind, "locator": {"by": "role", "role": "button", "name": form["submit"]},
            "label": form["submit"], "narration": narration or f'Click "{form["submit"]}"'}


def needs_warmup(model: AppModel, form: dict) -> bool:
    return bool(model.warmup) and form["kind"] != "add_to_cart" and form["kind"] != "search"


def prelude(model: AppModel, form: dict) -> list[dict]:
    steps = list(model.warmup) if needs_warmup(model, form) else []
    return steps + [{"kind": "goto", "path": form["page"], "narration": f"Open {form['page']}"}]


def aftermath(model: AppModel, form: dict) -> list[dict]:
    """After a submit: read the page we landed on, reload the attacked page, and look at stored state (the cart)."""
    steps = [{"kind": "snapshot"}, {"kind": "inspect", "path": form["page"]}]
    for path in model.state_pages:
        if path != form["page"]:
            steps.append({"kind": "inspect", "path": path, "narration": f"Check {path}"})
    return steps


def in_scope(form_or_endpoint: str, scope: re.Pattern | None) -> bool:
    return scope is None or bool(scope.search(form_or_endpoint))
