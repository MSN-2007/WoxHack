"""Hacker: weird inputs, one field at a time, plus applying promo codes again and again."""
from __future__ import annotations

from ..models import AppModel, Attack
from ..util import describe_value
from .common import aftermath, fill_steps, in_scope, prelude, submit_step

NUMBER_VALUES = ["-5", "0", "99999999", "1.5"]
TEXT_VALUES = ["", "A" * 10000, '<b data-bma="probe">x</b>', "' OR '1'='1"]
# Text where a number is expected can't be typed into a number box; the API attacker sends it instead.


def plan(model: AppModel, scope) -> list[Attack]:
    attacks = []
    for form in model.forms:
        if not in_scope(form["id"], scope) or form["kind"] == "search":
            continue
        for field in form["fields"]:
            values = NUMBER_VALUES if field["type"] == "number" else TEXT_VALUES
            for value in values:
                if form["kind"] == "coupon" and value == "A" * 10000:
                    continue
                steps = prelude(model, form)
                typing = fill_steps(form, {field["name"]: value})
                for step in typing:
                    if step["field"] == field["name"]:
                        step["narration"] = f'Typing {describe_value(value)} into "{field["label"]}"'
                steps += typing
                submit_at = len(steps)
                steps.append(submit_step(form))
                steps += aftermath(model, form)
                attacks.append(Attack("hacker", "value", form["id"], field["name"],
                                      f'Typing {describe_value(value)} into "{field["label"]}" on {form["page"]}',
                                      steps, {"route": form["route"], "value": value, "label": field["label"],
                                              "submit_step": submit_at, "page": form["page"]}))
        if form["kind"] == "coupon" and model.promo_codes:
            field = next(f for f in form["fields"] if f["type"] != "number")
            for code in model.promo_codes:
                steps = prelude(model, form)
                for n in range(5):
                    steps.append({"kind": "fill", "locator": field["locator"], "value": code, "field": field["name"],
                                  "label": field["label"], "narration": f"Applying {code} again ({n + 1}/5)"})
                    steps.append(submit_step(form))
                steps += aftermath(model, form)
                attacks.append(Attack("hacker", "coupon_stack", form["id"], field["name"],
                                      f"Applying promo code {code} five times on {form['page']}",
                                      steps, {"route": form["route"], "value": code, "label": field["label"],
                                              "page": form["page"]}))
    return attacks
