"""The Verifier: a suspect only becomes a bug if it happens again, twice, in fresh browsers.

Each replay opens a new browser context (no cookies, so DemoKart gives it a new cart),
runs the saved steps exactly, and runs the same rules. 2 of 2 is a confirmed bug,
1 of 2 a suspected (flaky) issue, 0 of 2 is discarded. Failures caused by the agent
itself or by the target being down are labelled as such and never count as bugs.
Re-tests after a fix use the same replay with the meaning turned around.
"""
from __future__ import annotations

import html
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from playwright.sync_api import Browser, Page
from playwright.sync_api import Error as PlaywrightError

from .models import Attack, Violation
from .rules import evaluate
from .runner import Outcome, run_steps
from .util import short

REPLAYS = 2


@dataclass
class Verdict:
    status: str                      # confirmed, suspected, discarded, automation_error, environment_issue
    hits: int
    attempts: int
    violation: Violation | None      # the violation from a successful replay (fresh evidence)
    steps: list[dict]
    screenshot: bytes | None = None
    trace: Path | None = None
    network: list[dict] = field(default_factory=list)
    console: list[str] = field(default_factory=list)
    error: str | None = None

    @property
    def reproduced(self) -> str:
        return f"{self.hits}/{self.attempts}"


def trim(steps: list[dict], violation: Violation) -> list[dict]:
    """The shortest prefix of the attack that still contains the step where the rule broke."""
    if violation.step_index is None:
        return list(steps)
    return list(steps[: violation.step_index + 1])


# ---------------------------------------------------------------- evidence screenshots

OUTLINE_JS = r"""([needle, caption]) => {
  const old = document.getElementById('bma-caption');
  if (old) old.remove();
  let target = null;
  if (needle) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (walker.currentNode.nodeValue.replace(/\s+/g, ' ').includes(needle)) { target = walker.currentNode.parentElement; break; }
    }
    if (!target) {
      for (const el of document.body.querySelectorAll('*')) {
        if (el.children.length < 4 && (el.innerText || '').replace(/\s+/g, ' ').includes(needle)) target = el;
      }
    }
  }
  if (target) {
    target.scrollIntoView({block: 'center'});
    target.style.outline = '3px solid #ef4444';
    target.style.outlineOffset = '3px';
    target.style.background = 'rgba(239,68,68,0.12)';
  }
  const box = document.createElement('div');
  box.id = 'bma-caption';
  box.textContent = caption;
  box.style.cssText = 'position:fixed;right:16px;bottom:16px;max-width:460px;z-index:2147483647;' +
    'background:#ef4444;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:10px 14px;' +
    'border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.35)';
  document.body.appendChild(box);
  return !!target;
}"""

API_CARD = """<!doctype html><html><body style="margin:0;background:#0b0b12;color:#e5e7eb;font:15px/1.5 system-ui,sans-serif">
<div style="max-width:1100px;margin:40px auto;padding:28px 32px;border:2px solid #ef4444;border-radius:16px;background:#11111b">
<div style="color:#f87171;font-weight:700;letter-spacing:.08em;font-size:12px">BREAKMYAPP · API EVIDENCE · {rule}</div>
<h1 style="font-size:24px;margin:8px 0 18px">{title}</h1>
<div style="color:#9ca3af;font-size:12px;margin-bottom:4px">REQUEST</div>
<pre style="background:#0b0b12;border:1px solid #27273a;border-radius:10px;padding:14px;white-space:pre-wrap;word-break:break-all">{request}</pre>
<div style="color:#9ca3af;font-size:12px;margin:14px 0 4px">RESPONSE · HTTP <b style="color:#f87171">{status}</b></div>
<pre style="background:#0b0b12;border:1px solid #27273a;border-radius:10px;padding:14px;white-space:pre-wrap;word-break:break-all">{response}</pre>
</div></body></html>"""


def needle_for(v: Violation) -> str | None:
    d = v.data
    for key in ("amount", "value"):
        if d.get(key):
            return str(d[key])
    if v.rule == "DISCOUNT_EXCEEDS_SUBTOTAL":
        return "Discount"
    if v.rule == "TOTAL_MISMATCH" and d.get("product"):
        return str(d["product"])
    return None


def make_evidence(violation: Violation) -> Callable[[Page, Outcome], bytes]:
    """A screenshot of the moment the rule broke, with the offending element outlined in red."""

    def capture(page: Page, out: Outcome) -> bytes:
        api_rule = violation.rule == "API_SERVER_ERROR" or (
            violation.rule in ("TOTAL_MISMATCH", "EMPTY_FORM_ACCEPTED") and page.url == "about:blank")
        if api_rule or page.url == "about:blank":
            call = next((c for c in out.api + out.requests if c["status"] >= 500), None) or \
                (out.api[0] if out.api else None)
            if call:
                body = call.get("json")
                request = f"{call['method']} {call['path']}" + (
                    f"\n\n{json.dumps(body, indent=2, ensure_ascii=False)[:1500]}" if body is not None else "")
                response = call.get("body")
                response = json.dumps(response, indent=2, ensure_ascii=False)[:1500] \
                    if not isinstance(response, str) else response[:1500]
                page.set_content(API_CARD.format(rule=violation.rule, title=html.escape(violation.evidence[:160]),
                                                 request=html.escape(request), status=call["status"],
                                                 response=html.escape(response or "(empty)")))
                return page.screenshot(type="png")
        try:
            page.evaluate(OUTLINE_JS, [needle_for(violation), short(violation.evidence, 200)])
        except PlaywrightError:
            pass
        return page.screenshot(type="png")

    return capture


# ---------------------------------------------------------------- replays

def replay(browser: Browser, base_url: str, attack: Attack, steps: list[dict], signature: str, ctx: dict, *,
           on_frame=None, frame_due=None, evidence_for: Violation | None = None,
           trace_path: Path | None = None) -> tuple[bool, Outcome, Violation | None]:
    """One fresh-browser replay. Returns (rule broke again?, outcome, the matching violation)."""
    out = run_steps(browser, base_url, steps, on_frame=on_frame, frame_due=frame_due,
                    evidence=make_evidence(evidence_for) if evidence_for else None, trace_path=trace_path)
    if out.error:
        return False, out, None
    match = next((v for v in evaluate(attack, out, ctx) if v.signature == signature), None)
    return match is not None, out, match


def verify(browser: Browser, base_url: str, attack: Attack, violation: Violation, ctx: dict, *,
           bug_dir: Path | None = None, on_frame=None, frame_due=None, on_attempt=None) -> Verdict:
    steps = trim(attack.steps, violation)
    hits, errors, best = 0, [], None
    for n in range(REPLAYS):
        trace = bug_dir / f"trace-{n + 1}.zip" if bug_dir else None
        ok, out, match = replay(browser, base_url, attack, steps, violation.signature, ctx,
                                on_frame=on_frame, frame_due=frame_due, evidence_for=violation, trace_path=trace)
        if out.error:
            errors.append((out.error_kind, out.error))
        if on_attempt:
            on_attempt(n + 1, "error" if out.error else ("broke" if ok else "held"))
        if ok:
            hits += 1
            if best is None:
                best = (match, out, trace)
        elif trace and trace.exists():
            trace.unlink()  # keep only traces of replays that reproduced the bug

    if hits == 0 and errors:
        kind = errors[0][0]
        return Verdict("environment_issue" if kind == "environment" else "automation_error", 0, REPLAYS,
                       None, steps, error=errors[0][1])
    status = {REPLAYS: "confirmed", 0: "discarded"}.get(hits, "suspected")
    verdict = Verdict(status, hits, REPLAYS, None, steps)
    if best:
        match, out, trace = best
        match.data = {**violation.data, **match.data}  # keep details only the first sighting knew (link text)
        verdict.violation = match
        verdict.screenshot = out.evidence
        verdict.trace = trace if trace and trace.exists() else None
        verdict.network = [{"method": c["method"], "path": c["path"], "status": c["status"]}
                           for c in (out.api + out.requests)][:20]
        verdict.console = out.console_errors[:10]
        if bug_dir and verdict.trace and verdict.trace.name != "trace.zip":
            final = bug_dir / "trace.zip"
            verdict.trace.replace(final)
            verdict.trace = final
        if bug_dir:
            for extra in bug_dir.glob("trace-*.zip"):
                extra.unlink()
    return verdict


def retest(browser: Browser, base_url: str, attack: Attack, steps: list[dict], signature: str, ctx: dict, *,
           bug_dir: Path | None = None, on_frame=None, frame_due=None, on_attempt=None) -> dict:
    """Replay a saved bug twice after a fix. 0/2 fixed, 2/2 still broken, 1/2 inconclusive."""
    hits, errors, shot = 0, [], None
    rule, location, fld = signature.split("|", 2)
    fake = Violation(rule, location, fld or None, "Re-test: same steps replayed after the fix")
    for _ in range(REPLAYS):
        ok, out, match = replay(browser, base_url, attack, steps, signature, ctx, on_frame=on_frame,
                                frame_due=frame_due, evidence_for=fake)
        if out.error:
            errors.append((out.error_kind, out.error))
        if on_attempt:
            on_attempt(_ + 1, "error" if out.error else ("broke" if ok else "held"))
        if ok:
            hits += 1
        shot = shot or out.evidence
    if errors and hits == 0 and len(errors) == REPLAYS:
        status = "environment_issue" if errors[0][0] == "environment" else "automation_error"
    else:
        status = {0: "fixed", REPLAYS: "still_broken"}.get(hits, "inconclusive")
    return {"status": status, "reproduced": f"{hits}/{REPLAYS}", "error": errors[0][1] if errors else None,
            "screenshot": shot}
