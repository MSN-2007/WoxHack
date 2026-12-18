"""The Reporter: bug cards, ₹ impact, fix prompts, health score and the saved report.

Titles, expected and actual text come from templates filled with observed values.
Everything a re-test needs (the attack, its trimmed steps, the rule context) is saved
with each bug, so a re-test replays exactly what proved the bug.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from .fix_prompt import fix_prompt
from .impact import impact
from .models import Attack, Violation
from .rules import RULES, SEVERITY_ORDER
from .util import PERSONAS, describe_value, short

WEIGHTS = {"critical": 25, "high": 10, "medium": 5, "low": 2}
FORMULA = "Health = max(0, 100 − 25 × Critical − 10 × High − 5 × Medium − 2 × Low)"


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def health(bugs: list[dict]) -> dict:
    open_bugs = [b for b in bugs if b["status"] == "confirmed" and b.get("retest", {}).get("status") != "fixed"]
    counts = {s: sum(b["severity"] == s for b in open_bugs) for s in WEIGHTS}
    score = max(0, 100 - sum(WEIGHTS[s] * n for s, n in counts.items()))
    return {"score": score, "open": counts, "formula": FORMULA}


# ---------------------------------------------------------------- human-readable steps

def step_text(step: dict) -> str | None:
    kind = step["kind"]
    if kind in ("goto", "inspect"):
        return f"Open {step['path']}"
    if kind == "fill":
        return f'Type {describe_value(step["value"])} into "{step.get("label") or step.get("field")}"'
    if kind == "click":
        return f'Click "{step.get("label", "the button")}"'
    if kind == "dblclick":
        return f'Double-click "{step.get("label", "the button")}"'
    if kind == "press":
        return f"Press {step['key']}"
    if kind == "reload":
        return "Reload the page"
    if kind == "back":
        return "Go back"
    if kind == "api":
        body = f" with {short(json.dumps(step['json'], ensure_ascii=False), 120)}" if "json" in step else ""
        return f"Send {step['method']} {step['path']}{body}"
    if kind == "count":
        return f"Count the records at {step['path']}"
    if kind == "json":
        return f"Read {step['path']}"
    return None


def readable_steps(steps: list[dict]) -> list[str]:
    lines: list[str] = []
    for step in steps:
        text = step_text(step)
        if text and (not lines or lines[-1] != text):
            lines.append(text)
    return lines


# ---------------------------------------------------------------- titles and expectations

def describe(attack: Attack, v: Violation) -> tuple[str, str, str]:
    """(title, expected, actual) for a confirmed bug."""
    d, m = v.data, attack.meta
    label, value = m.get("label"), m.get("value")
    typed = f'{describe_value(value)} in "{label}"' if label is not None and value is not None else None
    case = m.get("case")

    if v.rule == "PROMISE_BROKEN":
        page = "the home page" if d.get("promise_page") == "/" else d.get("promise_page")
        if d.get("kind") == "free_delivery":
            return (f"Free delivery above ₹{d['threshold']:,} isn't honoured",
                    f"Your site says “{d['promise']}” ({page}), so an order of ₹{d['threshold']:,} or more has no delivery fee.",
                    f"An order of ₹{d['subtotal']:,.0f} was charged ₹{d['fee']:,.0f} delivery.")
        return (f"The limit of {d.get('limit')} per order isn't enforced",
                f"Your site says “{d['promise']}” ({page}), so larger quantities are refused.",
                f"{d.get('quantity'):.0f} of one item were accepted.")
    if v.rule == "NEG_MONEY":
        title = f'{label} accepts {describe_value(value)}, so the total goes negative' if typed \
            else f"A negative amount appears on {v.location}"
        return (title, f'"{label or "The input"}" should reject {describe_value(value) if typed else "this"}, '
                f"and no amount of money should ever go below zero.",
                f'{describe_value(value).capitalize() if typed else "The input"} was accepted and '
                f'{d.get("path", v.location)} shows {d.get("amount")}.')
    if v.rule == "DISCOUNT_EXCEEDS_SUBTOTAL":
        if attack.kind == "coupon_stack":
            title = f"Promo code {value} can be applied again and again"
            actual = f"After applying {value} five times, the discount is ₹{d['discount']} on a ₹{d['subtotal']} subtotal."
        else:
            title = f"The discount is larger than the order on {v.location}"
            actual = f"The discount is ₹{d['discount']} on a ₹{d['subtotal']} subtotal."
        return title, "A promo code works once per order and the discount never exceeds the subtotal.", actual
    if v.rule == "TOTAL_MISMATCH":
        product = d.get("product") or "A product"
        return (f'{attack.target} trusts a "{v.field}" sent by the browser' if v.field
                else f"The cart charges a different price from the catalogue",
                "The server always uses the catalogue price and ignores prices sent by the browser.",
                f"Sending {case or 'a request'} to {attack.target} put {product} in the cart at "
                f"₹{d['charged_price']:,} instead of ₹{d['catalogue_price']:,}.")
    if v.rule == "DUPLICATE_RECORD":
        action = m.get("action", "one submit")
        noun = d.get("path", "").rstrip("/").split("/")[-1] or "records"
        return (f"{action[0].upper() + action[1:]} creates {d.get('created')} {noun}",
                f"One submit creates exactly one record, and repeat clicks are ignored.",
                f"{action[0].upper() + action[1:]} on {v.location} added {d.get('created')} {noun} "
                f"({d.get('before')} before, {d.get('after')} after).")
    if v.rule == "EMPTY_FORM_ACCEPTED":
        return (f"The {v.location} form is accepted with every field empty",
                "Required fields are checked, in the page and on the server, before anything is saved.",
                f"Submitting with every field empty was accepted: {d.get('method')} {d.get('path')} answered "
                f"HTTP {d.get('status')}.")
    if v.rule == "SERVER_ERROR":
        title = f"{describe_value(value).capitalize()} in \"{label}\" crashes {v.location}" if typed \
            else f"{v.location} crashes with HTTP {d.get('status')}"
        return (title, "The page handles this input and keeps working.",
                f"{d.get('path', v.location)} answered HTTP {d.get('status')}" +
                (f" after typing {typed}." if typed else "."))
    if v.rule == "API_SERVER_ERROR":
        title = f"{v.location} crashes when {case}" if case else \
            (f"{v.location} crashes after {typed}" if typed else f"{v.location} crashes")
        return (title, "The API answers bad input with a clear 4xx error instead of crashing.",
                f"{d.get('method')} {d.get('path')} answered HTTP {d.get('status')}" +
                (f" with: {short(d.get('response'), 100)}" if d.get("response") else "."))
    if v.rule == "JS_ERROR":
        return (f"{v.location} throws a JavaScript error",
                "The page loads without errors, even when there is no data to show.",
                f"{d.get('path', v.location)} threw: {d.get('message')}")
    if v.rule == "DEAD_LINK":
        return (f'The "{d.get("link_text")}" link leads to a missing page',
                "Every link leads to a page that exists.",
                f'"{d.get("link_text")}" on {d.get("from")} opens {v.location}, which answers HTTP {d.get("status")}.')
    if v.rule == "BROKEN_ASSET":
        return (f"{d.get('asset', 'A file')} is missing on {v.location}",
                "Every image and file on the page loads.",
                f"{d.get('asset')} on {d.get('path')} answered HTTP {d.get('status')}.")
    if v.rule == "BROKEN_VALUE":
        return (f'{v.location} shows "{d.get("value")}"' + (f" after {typed}" if typed else ""),
                "Numbers are validated before they are calculated and shown.",
                f'{d.get("path", v.location)} shows "{d.get("value")}" where an amount should be'
                + (f", after typing {typed}." if typed else "."))
    if v.rule == "HTML_INJECTION":
        return (f'HTML typed into "{label}" is shown as live HTML', "Text typed by users is escaped before display.",
                v.evidence)
    return v.rule, RULES.get(v.rule, {}).get("definition", ""), v.evidence


def endpoint_of(attack: Attack, v: Violation, network: list[dict]) -> str | None:
    if " " in v.location and v.location.split(" ")[0].isupper():
        return v.location
    if attack.persona == "api":
        return attack.target
    writes = [c for c in network if c["method"] in ("POST", "PUT", "PATCH", "DELETE")]
    # the attacking call comes last; earlier writes are setup (for example adding an item to the cart)
    return f"{writes[-1]['method']} {writes[-1]['path']}" if writes else None


def bug_record(n: int, mission_id: str, attack: Attack, verdict, occurrences: int, bug_dir: Path,
               artifact_root: Path) -> dict:
    v = verdict.violation
    title, expected, actual = describe(attack, v)
    rule = RULES.get(v.rule, {})
    rel = lambda p: p.relative_to(artifact_root).as_posix() if p else None  # noqa: E731
    shot = None
    if verdict.screenshot:
        bug_dir.mkdir(parents=True, exist_ok=True)
        shot = bug_dir / "screenshot.png"
        shot.write_bytes(verdict.screenshot)
    bug = {
        "id": f"BUG-{n}", "mission_id": mission_id, "rule": v.rule, "title": title,
        "severity": rule.get("severity", "medium"), "status": verdict.status,
        "persona": attack.persona, "persona_name": PERSONAS.get(attack.persona, {}).get("name", attack.persona),
        "location": v.location, "field": v.field, "endpoint": endpoint_of(attack, v, verdict.network),
        "expected": expected, "actual": actual, "steps": readable_steps(verdict.steps),
        "evidence": {"screenshot": rel(shot), "trace": rel(verdict.trace), "network": verdict.network,
                     "console": verdict.console, "detail": v.evidence, "data": v.data},
        "reproduced": verdict.reproduced, "impact": impact(v.rule, v.data, attack.meta),
        "explanation": None, "signature": v.signature, "occurrences": occurrences, "found_at": now(),
        "history": [{"at": now(), "event": verdict.status, "reproduced": verdict.reproduced}],
        "replay": {"attack": attack.to_dict(), "steps": verdict.steps},
    }
    bug["fix_prompt"] = fix_prompt(bug)
    return bug


def sort_bugs(bugs: list[dict]) -> list[dict]:
    return sorted(bugs, key=lambda b: (SEVERITY_ORDER.get(b["severity"], 9), b["found_at"]))


# ---------------------------------------------------------------- files

def write_report(report: dict, mission_dir: Path) -> None:
    mission_dir.mkdir(parents=True, exist_ok=True)
    (mission_dir / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    (mission_dir / "report.md").write_text(markdown(report), encoding="utf-8")


def markdown(report: dict) -> str:
    h = report["health"]
    lines = [f"# BreakMyApp report · {report['mission_id']}", "",
             f"**Target:** {report['target']}  ", f"**Mission:** {report['mission_label']}  ",
             f"**Ran:** {report['started_at']} → {report['finished_at']}  ",
             f"**Health:** {h['score']}/100 ({h['formula']})", "", report.get("summary", ""), "",
             "| ID | Severity | Bug | Where | Proof | Status |", "|---|---|---|---|---|---|"]
    for b in report["bugs"]:
        status = b.get("retest", {}).get("status", b["status"])
        lines.append(f"| {b['id']} | {b['severity']} | {b['title']} | `{b['location']}` | {b['reproduced']} | {status} |")
    for b in report["bugs"]:
        lines += ["", f"## {b['id']} · {b['title']}", "",
                  f"- **Severity:** {b['severity']} · **Rule:** {b['rule']} · **Found by:** {b['persona_name']}",
                  f"- **Where:** `{b['location']}`" + (f" (API `{b['endpoint']}`)" if b.get("endpoint") else ""),
                  f"- **Reproduced:** {b['reproduced']} in fresh browsers",
                  f"- **Expected:** {b['expected']}", f"- **Actual:** {b['actual']}",
                  f"- **₹ impact:** {b['impact']}", "", "Steps:", ""]
        lines += [f"{n}. {s}" for n, s in enumerate(b["steps"], 1)]
        if b["evidence"].get("screenshot"):
            lines += ["", f"![evidence](bugs/{b['id']}/screenshot.png)"]
        if b.get("explanation"):
            lines += ["", f"*AI explanation:* {b['explanation']}"]
        lines += ["", "<details><summary>Fix prompt</summary>", "", "```text", b["fix_prompt"], "```", "", "</details>"]
    if report.get("suspected"):
        lines += ["", "## Suspected issues (1/2, needs a human look)", ""]
        lines += [f"- {s['rule']} at `{s['location']}`: {s['evidence']}" for s in report["suspected"]]
    if report.get("untested"):
        lines += ["", "## What we haven't tested", ""]
        lines += [f"- {u['what']}: {u['reason']}" for u in report["untested"][:40]]
    return "\n".join(lines) + "\n"
