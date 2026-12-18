"""Confused Grandparent: empty forms, the wrong kind of data in each box."""
from __future__ import annotations

from ..models import AppModel, Attack
from .common import aftermath, fill_steps, in_scope, prelude, submit_step

SWAPS = {"tel": "grandma@example.com", "email": "9876543210"}


def plan(model: AppModel, scope) -> list[Attack]:
    attacks = []
    for form in model.forms:
        if not in_scope(form["id"], scope) or form["kind"] == "search":
            continue
        steps = prelude(model, form) + fill_steps(form, empty=True)
        submit_at = len(steps)
        steps.append(submit_step(form, narration=f'Clicking "{form["submit"]}" with every box empty'))
        steps += aftermath(model, form)
        attacks.append(Attack("grandparent", "empty_submit", form["id"], None,
                              f'Submitting the "{form["submit"]}" form on {form["page"]} with nothing filled in',
                              steps, {"route": form["route"], "required": form.get("required", False),
                                      "submit_step": submit_at, "page": form["page"]}))

        swaps = {f["name"]: SWAPS[f["type"]] for f in form["fields"] if f["type"] in SWAPS}
        if swaps:
            steps = prelude(model, form) + fill_steps(form, swaps)
            submit_at = len(steps)
            steps.append(submit_step(form, narration="Putting an email in the phone box and a phone number in the email box"))
            steps += aftermath(model, form)
            attacks.append(Attack("grandparent", "wrong_data", form["id"], None,
                                  f'Filling the "{form["submit"]}" form on {form["page"]} with the wrong kind of data',
                                  steps, {"route": form["route"], "submit_step": submit_at, "page": form["page"]}))
    return attacks
