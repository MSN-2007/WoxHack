"""Impatient User: double-clicks every submit button and counts what it created."""
from __future__ import annotations

from ..models import AppModel, Attack
from .common import aftermath, fill_steps, in_scope, prelude, submit_step


def plan(model: AppModel, scope) -> list[Attack]:
    attacks = []
    for form in model.forms:
        if not in_scope(form["id"], scope) or form["kind"] == "search":
            continue
        steps = prelude(model, form)
        before = [{"kind": "count", "path": p} for p in model.collections]
        steps = steps[:-1] + before + steps[-1:]  # count records just before opening the form
        steps += fill_steps(form)
        submit_at = len(steps)
        steps.append(submit_step(form, "dblclick", f'Double-clicking "{form["submit"]}"'))
        steps.append({"kind": "wait", "ms": 900})
        steps += [{"kind": "count", "path": p} for p in model.collections]
        steps += aftermath(model, form)
        attacks.append(Attack("impatient", "double_submit", form["id"], None,
                              f'Double-clicking "{form["submit"]}" on {form["page"]}', steps,
                              {"route": form["route"], "action": f'double-click on "{form["submit"]}"',
                               "submit_step": submit_at, "page": form["page"]}))
    return attacks
