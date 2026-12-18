"""Runs a list of steps in a fresh browser session and records what happened.

Every attack, every proof replay and every re-test goes through run_steps, so a bug's
saved steps are exactly what the agent did when it found it. Locators are role-, label-
or placeholder-based where possible, so replays stay stable.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable
from urllib.parse import urljoin

from playwright.sync_api import Browser, Page
from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import TimeoutError as PlaywrightTimeout

from .config import AGENT_HEADER
from .policy import Policy
from .util import path_of, route_template

IGNORED_CONSOLE = ("Failed to load resource",)
UI_KINDS = {"goto", "inspect", "fill", "click", "dblclick", "press", "reload", "back", "snapshot"}
SETTLE_MS = 250
ACTION_KINDS = {"fill", "click", "dblclick", "press", "api"}  # what the action budget counts


@dataclass
class Snap:
    step: int
    path: str
    route: str
    status: int | None
    text: str
    probe: bool


@dataclass
class Outcome:
    snaps: list[Snap] = field(default_factory=list)
    requests: list[dict] = field(default_factory=list)       # fetch/xhr made by the page
    api: list[dict] = field(default_factory=list)            # direct API calls
    json: dict = field(default_factory=dict)
    counts: dict[str, list] = field(default_factory=dict)
    page_errors: list[dict] = field(default_factory=list)
    console_errors: list[str] = field(default_factory=list)
    failed_assets: list[dict] = field(default_factory=list)
    blocked: list[str] = field(default_factory=list)
    error: str | None = None
    error_kind: str | None = None                            # "automation" or "environment"
    evidence: bytes | None = None


def resolve(page: Page, locator: dict):
    by = locator["by"]
    if by == "role":
        return page.get_by_role(locator["role"], name=locator["name"], exact=True).first
    if by == "label":
        return page.get_by_label(locator["name"], exact=True).first
    if by == "placeholder":
        return page.get_by_placeholder(locator["name"], exact=True).first
    return page.locator(locator["value"]).first


def _settle(page: Page) -> None:
    try:
        page.wait_for_load_state("networkidle", timeout=4000)
    except PlaywrightTimeout:
        pass


def _parse(resp) -> object:
    try:
        return resp.json()
    except Exception:
        try:
            return resp.text()[:2000]
        except Exception:
            return None


def run_steps(browser: Browser, base_url: str, steps: list[dict], policy: Policy | None = None, *,
              charge: bool = False, on_step: Callable[[dict], None] | None = None,
              on_frame: Callable[[bytes], None] | None = None, frame_due: Callable[[], bool] | None = None,
              evidence: Callable[[Page, Outcome], bytes] | None = None, timeout_ms: int = 8000,
              trace_path: Path | None = None) -> Outcome:
    out = Outcome()
    opts = {"viewport": {"width": 1280, "height": 800}, "extra_http_headers": AGENT_HEADER}
    pick = getattr(browser, "context_for", None)   # signed-in only for steps behind a login
    context = pick(steps, **opts) if pick else browser.new_context(**opts)
    context.set_default_timeout(timeout_ms)
    if trace_path is not None:
        context.tracing.start(screenshots=True, snapshots=True)
    state = {"i": 0, "nav": None}

    if policy is not None:
        def guard(route):
            if policy.allows(route.request.url):
                route.continue_()
            else:
                out.blocked.append(route.request.url)
                policy.blocked.append({"url": route.request.url, "reason": "outside the allowed hosts"})
                route.abort("blockedbyclient")
        context.route("**/*", guard)

    page = context.new_page()

    def on_response(resp):
        req = resp.request
        try:
            if req.is_navigation_request() and resp.frame == page.main_frame:
                state["nav"] = resp.status
        except PlaywrightError:
            pass
        kind = req.resource_type
        if kind in ("fetch", "xhr"):
            try:
                body = req.post_data_json
            except Exception:
                body = None
            out.requests.append({"step": state["i"], "method": req.method, "path": path_of(resp.url),
                                 "status": resp.status, "json": body})
        elif kind in ("image", "stylesheet", "script", "font") and resp.status >= 400:
            out.failed_assets.append({"step": state["i"], "url": resp.url, "path": path_of(resp.url),
                                      "status": resp.status, "page": path_of(page.url)})

    def on_console(msg):
        if msg.type == "error" and not msg.text.startswith(IGNORED_CONSOLE):
            out.console_errors.append(msg.text)

    page.on("response", on_response)
    page.on("console", on_console)
    page.on("pageerror", lambda exc: out.page_errors.append(
        {"step": state["i"], "path": path_of(page.url), "message": str(exc).splitlines()[0]}))

    def snapshot(i: int, status):
        try:
            text = page.inner_text("body")
        except PlaywrightError:
            text = ""
        try:
            probe = page.locator('[data-bma="probe"]').count() > 0
        except PlaywrightError:
            probe = False
        path = path_of(page.url)
        out.snaps.append(Snap(i, path, route_template(path), status, text, probe))

    try:
        for i, step in enumerate(steps):
            state["i"] = i
            kind = step["kind"]
            if charge and policy is not None:
                if kind in ACTION_KINDS:
                    policy.charge()
                else:
                    policy.check_time()
            if kind in ("goto", "inspect"):
                resp = page.goto(urljoin(base_url, step["path"]), wait_until="load")
                _settle(page)
                if kind == "inspect":
                    snapshot(i, resp.status if resp else state["nav"])
            elif kind == "snapshot":
                _settle(page)
                snapshot(i, state["nav"])
            elif kind == "fill":
                resolve(page, step["locator"]).fill(str(step["value"]))
            elif kind in ("click", "dblclick"):
                target = resolve(page, step["locator"])
                target.dblclick() if kind == "dblclick" else target.click()
                page.wait_for_timeout(SETTLE_MS)
                _settle(page)
            elif kind == "press":
                page.keyboard.press(step["key"])
                _settle(page)
            elif kind == "reload":
                page.reload(wait_until="load")
                _settle(page)
            elif kind == "back":
                page.go_back(wait_until="load")
                _settle(page)
            elif kind == "wait":
                page.wait_for_timeout(step.get("ms", 500))
            elif kind in ("api", "json", "count"):
                url = urljoin(base_url, step["path"])
                if policy is not None and not policy.allows(url):
                    out.blocked.append(url)
                    continue
                if kind == "api":
                    has_body = "json" in step
                    resp = context.request.fetch(
                        url, method=step["method"], data=json.dumps(step["json"]) if has_body else None,
                        headers={"Content-Type": "application/json"} if has_body else None)
                    out.api.append({"step": i, "method": step["method"], "path": step["path"],
                                    "status": resp.status, "body": _parse(resp), "json": step.get("json")})
                else:
                    data = _parse(context.request.get(url))
                    if kind == "json":
                        out.json[step["name"]] = data
                    else:
                        items = data if isinstance(data, list) else (
                            data.get("items") if isinstance(data, dict) else None)
                        out.counts.setdefault(step["path"], []).append(
                            len(items) if isinstance(items, list) else None)
            else:
                raise ValueError(f"Unknown step kind {kind}")

            if on_step and step.get("narration"):
                on_step(step)
            if on_frame and kind in UI_KINDS and (frame_due is None or frame_due()):
                try:
                    on_frame(page.screenshot(type="jpeg", quality=55))
                except PlaywrightError:
                    pass

        if evidence is not None:
            out.evidence = evidence(page, out)
    except PlaywrightError as exc:
        message = str(exc).splitlines()[0]
        out.error = message
        out.error_kind = "environment" if any(s in message for s in (
            "ERR_CONNECTION_REFUSED", "ECONNREFUSED", "ERR_NAME_NOT_RESOLVED", "ERR_CONNECTION_RESET")) else "automation"
    finally:
        if trace_path is not None:
            try:
                trace_path.parent.mkdir(parents=True, exist_ok=True)
                context.tracing.stop(path=str(trace_path))
            except PlaywrightError:
                pass
        context.close()
    return out
