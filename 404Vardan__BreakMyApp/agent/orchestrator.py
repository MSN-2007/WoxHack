"""The Orchestrator: runs one mission from start to finish.

queued → mapping → attacking → verifying → reporting → completed (or cancelled / failed).
It enforces scope and budgets, runs each attack in its own fresh browser, passes every
outcome through the rules, sends suspects to the Verifier, and hands proven bugs to the
Reporter. The command line and the backend both drive missions through this class.
"""
from __future__ import annotations

import json
import re
import threading
from datetime import datetime
from pathlib import Path

from playwright.sync_api import sync_playwright

from . import attacks
from .config import Config
from .events import Emitter
from .llm import LLM
from .models import AppModel, Attack, Violation
from .policy import BudgetExceeded, Policy
from .promises import extract as promise_extract
from .attacks import promise as promise_attacks
from .reporter import bug_record, health, now, sort_bugs, write_report
from .rules import RULES, SEVERITY_ORDER, evaluate
from .runner import run_steps
from .scout import Scout
from .verifier import retest as retest_bug
from .verifier import verify

MAX_VERIFY = 40          # signatures sent to the Verifier per mission
TRIES_PER_SIGNATURE = 2  # if the first occurrence won't reproduce, try one more


def new_mission_id() -> str:
    return f"m_{datetime.now():%Y%m%d_%H%M%S}"


class Mission:
    def __init__(self, target_url: str, mission_type: str = "full", personas: list[str] | None = None, *,
                 owner_confirmed: bool = False, config: Config | None = None, emitter: Emitter | None = None,
                 mission_id: str | None = None, priority_routes: list[str] | None = None,
                 labs: list[str] | None = None, login: dict | None = None):
        self.target = target_url.rstrip("/") + "/"
        self.mission_type = mission_type if mission_type in attacks.MISSIONS else "full"
        self.personas = personas
        self.labs = labs or []                         # extra checks to run after the main test
        # test account for pages behind a login: {"url", "username", "password"}; the password is dropped after use
        self.login = dict(login) if login and login.get("username") and login.get("password") else None
        self.signed_in_as: str | None = None
        self.priority_routes = priority_routes or []   # routes built from vague prompts (Prompt Forensics)
        self.config = config or Config()
        self.emitter = emitter or Emitter()
        self.id = mission_id or new_mission_id()
        self.dir = self.config.artifact_dir / "missions" / self.id
        self.policy = Policy(self.config, self.target, owner_confirmed)
        self.cancel_event = threading.Event()
        self.state = "queued"
        self.llm = LLM()
        self.stats = {"pages": 0, "forms": 0, "endpoints": 0, "attacks_planned": 0, "attacks_run": 0,
                      "ui_attacks": 0, "api_requests": 0, "suspects": 0}

    # ------------------------------------------------------------ helpers

    def set_state(self, state: str) -> None:
        self.state = state
        self.emitter.emit("mission.state", state=state, mission_id=self.id)

    def cancel(self) -> None:
        self.cancel_event.set()

    def _node_status(self, location: str, status: str) -> None:
        self.emitter.emit("scout.node.status", key=location, status=status)

    def _promises(self, browser, model: AppModel) -> list[dict]:
        """Promises written on the app's pages (banners, footers, delivery pages)."""
        texts = {route: text for route, text in model.baseline.items()}
        for path, facts in model.pages.items():
            texts.setdefault(path, facts.get("text", "") if isinstance(facts, dict) else "")
        found = promise_extract.find(texts)
        for p in found:
            self.emitter.emit("promise.found", promise=p)
        if found:
            self.emitter.say(f"Found {len(found)} promise(s) on the site, e.g. “{found[0]['quote'][:80]}”",
                             persona="promise", kind="info")
        return found

    def _catalogue(self, browser, model: AppModel):
        if not model.catalogue_path:
            return None
        out = run_steps(browser, self.target, [{"kind": "json", "name": "catalogue", "path": model.catalogue_path}],
                        self.policy)
        return out.json.get("catalogue")

    def _prompt_guided(self, plan: list[Attack]) -> list[Attack]:
        """Attacks on features built from vague prompts go first. This only changes the order."""
        def risky(a: Attack) -> bool:
            path = re.sub(r"\{[^}]*\}", "{}", a.target.split(" ")[-1].split("#")[0])
            return any(re.sub(r"\{[^}]*\}|:\w+|\[[^\]]*\]", "{}", r).rstrip("/") == path.rstrip("/")
                       for r in self.priority_routes)
        first = [a for a in plan if risky(a)]
        if first:
            self.emitter.say(f"Prompt-guided: {len(first)} attacks on features built from vague prompts go first",
                             kind="info")
            for a in first:
                a.narration = f"Prompt-guided: {a.narration}" if a.narration else a.narration
        return first + [a for a in plan if not risky(a)]

    # ------------------------------------------------------------ the mission

    def run(self) -> dict:
        started = now()
        report: dict = {"mission_id": self.id, "target": self.target, "mission_type": self.mission_type,
                        "mission_label": attacks.MISSIONS[self.mission_type]["label"], "started_at": started}
        if not self.policy.target_allowed:
            self.set_state("failed")
            self.emitter.say(f"{self.target} is not on the allowlist. Confirm you own the app to test it.",
                             kind="blocked")
            report.update(status="failed", error="target not allowed")
            return report
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(headless=not self.config.headed, slow_mo=self.config.slow_mo)
                try:
                    report.update(self._run(pw, browser))
                finally:
                    browser.close()
        except Exception as exc:  # report the failure instead of losing the mission
            self.set_state("failed")
            self.emitter.say(f"Mission failed: {exc}", kind="error")
            report.update(status="failed", error=str(exc))
            report["finished_at"] = now()
            return report
        report["finished_at"] = now()
        report["summary"] = self.llm.summary(report)
        write_report(report, self.dir)
        self.set_state("cancelled" if report["status"] == "cancelled" else "completed")
        self.emitter.emit("mission.done", mission_id=self.id, health=report["health"],
                          counts=report["counts"], status=report["status"])
        return report

    def _sign_in(self, pw, browser):
        """Sign in once with the test account; every browser after this starts signed in."""
        from .auth import SignedInBrowser, SignedInPlaywright, SignInFailed, sign_in
        login, self.login = self.login, None
        self.set_state("signing in")
        self.emitter.say(f"Signing in as {login['username']} (test account)")
        try:
            state = sign_in(browser, self.target, login.get("url") or "login", login["username"], login["password"], self.policy)
        except (SignInFailed, Exception) as exc:  # noqa: BLE001 (any failure: test without signing in)
            self.emitter.say(f"Couldn't sign in: {exc}. Testing without signing in.", kind="warn")
            return pw, browser, f"Sign-in failed: {exc}"
        self.signed_in_as = login["username"]
        self.emitter.say(f"Signed in. Pages behind the login will be tested too.")
        self._plain_pw = pw
        return SignedInPlaywright(pw, state), SignedInBrowser(browser, state), None

    def _run(self, pw, browser) -> dict:
        model = AppModel(self.target)
        untested: list[dict] = []
        if self.login:
            pw, browser, problem = self._sign_in(pw, browser)
            if problem:
                untested.append({"what": "Pages behind the login", "reason": problem})

        # 1. map
        self.set_state("mapping")
        scout = Scout(browser, pw, model, self.policy, self.emitter)
        try:
            scout.run()
        except BudgetExceeded as exc:
            self.emitter.say(f"Stopped mapping: {exc}", kind="warn")
        self.stats.update(pages=len(model.pages), forms=len(model.forms), endpoints=len(model.endpoints))
        if getattr(browser, "signed_in", False):
            paths = [*model.pages, *(e["path"] for e in model.endpoints if e.get("method") == "GET" and "{" not in e["path"])]
            private = browser.find_private(self._plain_pw, self.target, paths)
            self.emitter.say(f"Behind the login: {', '.join(sorted(private)) or 'nothing found'}. "
                             "Only those are tested signed in; everything else starts in a fresh browser.")
        ctx = model.rule_context()
        suspects: dict[str, list[tuple[Attack, Violation]]] = {}

        def add(attack: Attack, v: Violation) -> None:
            first = v.signature not in suspects
            suspects.setdefault(v.signature, []).append((attack, v))
            if first:
                self.stats["suspects"] += 1
                self.emitter.emit("suspect", rule=v.rule, location=v.location, field=v.field,
                                  evidence=v.evidence, persona=attack.persona, signature=v.signature)
                self._node_status(v.location, "suspect")

        for attack, v in scout.findings:
            add(attack, v)

        # 2. attack
        self.set_state("attacking")
        plan = attacks.plan(model, self.mission_type, self.personas)
        promises = self._promises(browser, model)
        if promises and (self.personas is None or "promise" in self.personas) and self.mission_type != "signup":
            plan = promise_attacks.plan(model, promises, self._catalogue(browser, model)) + plan
        if self.priority_routes:
            plan = self._prompt_guided(plan)
        self.stats["attacks_planned"] = len(plan)
        self.emitter.say(f"{len(plan)} attacks planned", kind="info")
        stopped = None
        for i, attack in enumerate(plan):
            if self.cancel_event.is_set():
                stopped = "cancelled by the user"
            else:
                try:
                    self.policy.check_time()
                except BudgetExceeded as exc:
                    stopped = str(exc)
            if stopped:
                untested += [{"what": f"{a.persona}: {a.narration or a.meta.get('case', a.target)}",
                              "reason": stopped} for a in plan[i:]]
                self.emitter.say(f"Stopped attacking: {stopped}. {len(plan) - i} attacks not run.", kind="warn")
                break
            if attack.narration:
                self.emitter.emit("attack.start", persona=attack.persona, kind=attack.kind,
                                  target=attack.target, narration=attack.narration)
            persona = attack.persona
            try:
                out = run_steps(browser, self.target, attack.steps, self.policy, charge=True,
                                on_step=None if attack.quiet else
                                (lambda s, p=persona: self.emitter.say(s["narration"], persona=p,
                                                                       page=s.get("path"), kind="action")),
                                on_frame=self.emitter.frame if self.emitter.wants_frames else None,
                                frame_due=self.emitter.frame_due)
            except BudgetExceeded as exc:
                stopped = str(exc)
                untested += [{"what": f"{a.persona}: {a.narration or a.meta.get('case', a.target)}",
                              "reason": stopped} for a in plan[i:]]
                self.emitter.say(f"Stopped attacking: {stopped}", kind="warn")
                break
            self.stats["attacks_run"] += 1
            self.stats["api_requests" if attack.persona == "api" else "ui_attacks"] += 1
            if out.error_kind == "environment":
                self.emitter.say(f"The app stopped answering: {out.error}", kind="error")
            elif out.error:
                self.emitter.emit("automation_error", target=attack.target, error=out.error)
            for v in evaluate(attack, out, ctx):
                add(attack, v)

        # 3. verify
        self.set_state("verifying")
        order = sorted(suspects.items(), key=lambda kv: SEVERITY_ORDER.get(RULES.get(kv[1][0][1].rule, {})
                                                                         .get("severity"), 9))
        bugs, suspected, discarded, errors = [], [], [], []
        for n, (signature, found) in enumerate(order):
            if n >= MAX_VERIFY or self.cancel_event.is_set():
                untested += [{"what": f"Proof of {s}", "reason": "verification budget used up"} for s, _ in order[n:]]
                break
            rule, location = found[0][1].rule, found[0][1].location
            self.emitter.emit("verify.start", signature=signature, rule=rule, location=location)
            self.emitter.say(f"Proving {rule} at {location}: replaying in 2 fresh browsers", persona="verifier")
            bug_dir = self.dir / "bugs" / f"BUG-{len(bugs) + 1}"
            verdict = None
            for attack, v in found[:TRIES_PER_SIGNATURE]:
                verdict = verify(browser, self.target, attack, v, ctx, bug_dir=bug_dir,
                                 on_frame=self.emitter.frame if self.emitter.wants_frames else None,
                                 frame_due=self.emitter.frame_due,
                                 on_attempt=lambda a, r, sig=signature: self.emitter.emit(
                                     "verify", signature=sig, attempt=a, of=2, result=r))
                if verdict.status in ("confirmed", "suspected"):
                    break
            if verdict.status == "confirmed":
                bug = bug_record(len(bugs) + 1, self.id, attack, verdict, len(found), bug_dir, self.config.artifact_dir)
                bug["explanation"] = self.llm.explain(bug)
                bugs.append(bug)
                self.emitter.emit("bug.confirmed", bug={k: v for k, v in bug.items() if k != "replay"})
                self._node_status(location, "bug")
            elif verdict.status == "suspected":
                suspected.append({"rule": rule, "location": location, "evidence": found[0][1].evidence,
                                  "reproduced": verdict.reproduced, "signature": signature})
                self.emitter.emit("bug.suspected", **suspected[-1])
                self._node_status(location, "suspect")
            elif verdict.status == "discarded":
                discarded.append({"rule": rule, "location": location, "signature": signature})
                self.emitter.emit("bug.discarded", rule=rule, location=location, signature=signature)
                self._node_status(location, "ok")
            else:
                errors.append({"rule": rule, "location": location, "kind": verdict.status, "error": verdict.error})
                self.emitter.emit(verdict.status, rule=rule, location=location, error=verdict.error)

        # 4. extra checks (labs): measurements listed apart from proven bugs
        lab_results = []
        if self.labs and not self.cancel_event.is_set():
            from .labs import run_labs
            self.set_state("extra checks")
            lab_results = run_labs(browser, self.target, model.pages, self.policy, self.labs,
                                   say=lambda s: self.emitter.say(s, persona="scout", kind="info"))
            for r in lab_results:
                self.emitter.emit("lab.result", id=r["id"], name=r["name"], summary=r["summary"],
                                  findings=len([f for f in r["findings"] if f["severity"] != "info"]))

        # 5. report
        self.set_state("reporting")
        bugs = sort_bugs(bugs)
        for p in promises:
            if not p["testable"]:
                untested.append({"what": f"Promise: “{p['quote']}”", "reason": p.get("reason", "can't be tested")})
                continue
            tested = any(a.kind == "promise" and a.meta["promise"]["id"] == p["id"] for a in plan)
            broken = next((b for b in bugs if b["rule"] == "PROMISE_BROKEN"
                           and b.get("replay", {}).get("attack", {}).get("meta", {}).get("promise", {}).get("id") == p["id"]), None)
            p["status"] = "broken" if broken else ("kept" if tested else "untested")
            p["bug_id"] = broken["id"] if broken else None
            p["contract"] = promise_extract.describe(p)
            if not tested:
                p["reason"] = "The app's cart couldn't be reached through its API"
                untested.append({"what": f"Promise: “{p['quote']}”", "reason": p["reason"]})
        untested += [{"what": b["url"], "reason": b["reason"]} for b in self.policy.blocked]
        untested += [{"what": path, "reason": "needs sign-in: add a test account to test it"}
                     for path, f in model.pages.items() if f.get("needs_sign_in")]
        return {
            "status": "cancelled" if self.cancel_event.is_set() else "completed",
            "bugs": bugs, "suspected": suspected, "discarded": discarded, "errors": errors,
            "signed_in_as": self.signed_in_as, "untested": _unique(untested), "health": health(bugs), "stats": self.stats,
            "counts": {"confirmed": len(bugs), "suspected": len(suspected), "discarded": len(discarded),
                       "errors": len(errors)},
            "rule_context": ctx,
            "promises": promises,
            "labs": lab_results,
            "map": {"nodes": list(model.nodes.values()), "edges": list(model.edges.values())},
            "elapsed_seconds": round(self.policy.elapsed, 1),
        }


def _unique(items: list[dict]) -> list[dict]:
    seen, out = set(), []
    for item in items:
        key = (item["what"], item["reason"])
        if key not in seen:
            seen.add(key)
            out.append(item)
    return out


# ---------------------------------------------------------------- re-test

def run_retest(mission_dir: Path, bug_ids: list[str] | None = None, *, emitter: Emitter | None = None,
               headed: bool = False) -> dict:
    """Replay saved bugs twice after a fix, update the report and the health score."""
    emitter = emitter or Emitter()
    report_path = mission_dir / "report.json"
    report = json.loads(report_path.read_text(encoding="utf-8"))
    ctx = report["rule_context"]
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=not headed)
        try:
            for bug in report["bugs"]:
                if bug_ids and bug["id"] not in bug_ids:
                    continue
                emitter.emit("retest.start", bug_id=bug["id"], title=bug["title"])
                attack = Attack.from_dict(bug["replay"]["attack"])
                result = retest_bug(browser, report["target"], attack, bug["replay"]["steps"], bug["signature"], ctx,
                                    on_frame=emitter.frame if emitter.wants_frames else None,
                                    frame_due=emitter.frame_due,
                                    on_attempt=lambda a, r, b=bug["id"]: emitter.emit(
                                        "retest", bug_id=b, attempt=a, of=2, result=r))
                shot = result.pop("screenshot")
                stamp = datetime.now().strftime("%H%M%S")
                if shot:
                    path = mission_dir / "bugs" / bug["id"] / f"retest-{stamp}.png"
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(shot)
                    result["screenshot"] = path.relative_to(mission_dir.parent.parent).as_posix()
                result["at"] = now()
                bug["retest"] = result
                bug.setdefault("history", []).append({"at": result["at"], "event": f"retest: {result['status']}",
                                                      "reproduced": result["reproduced"]})
                results.append({"id": bug["id"], "title": bug["title"], **result})
                emitter.emit("retest.result", bug_id=bug["id"], **result)
        finally:
            browser.close()
    report["health"] = health(report["bugs"])
    write_report(report, mission_dir)
    emitter.emit("retest.completed", health=report["health"], results=results)
    return {"results": results, "health": report["health"]}
