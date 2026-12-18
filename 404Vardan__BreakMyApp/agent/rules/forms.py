"""Rules for forms."""
from __future__ import annotations

from ..models import Attack, Violation
from ..runner import Outcome


def check(attack: Attack, out: Outcome, ctx: dict) -> list[Violation]:
    if attack.kind != "empty_submit" or not attack.meta.get("required"):
        return []
    submit_step = attack.meta.get("submit_step", 0)
    accepted = [r for r in out.requests
                if r["step"] >= submit_step and r["method"] in ("POST", "PUT", "PATCH") and 200 <= r["status"] < 300]
    if not accepted:
        return []
    r = accepted[0]
    return [Violation("EMPTY_FORM_ACCEPTED", attack.meta.get("route", attack.target), None,
                      f"The form was submitted with every required field empty and "
                      f"{r['method']} {r['path']} answered {r['status']}",
                      {"method": r["method"], "path": r["path"], "status": r["status"]}, None)]
