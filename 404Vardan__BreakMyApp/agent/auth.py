"""Testing behind a login: sign in once with a test account, then every browser the mission opens
starts signed in (the same cookies and storage). The password is used once and never saved."""
from __future__ import annotations

import re
from urllib.parse import urljoin, urlparse

from playwright.sync_api import Browser, Error as PlaywrightError

from .config import AGENT_HEADER
from .util import route_template

USER_FIELDS = ("input[autocomplete='username']", "input[type='email']", "input[name*='email' i]",
               "input[name*='user' i]", "input[id*='email' i]", "input[id*='user' i]", "input[type='text']")
SUBMIT = ("button[type='submit']", "input[type='submit']")
SIGN_OUT = re.compile(r"log-?out|sign-?out|logoff", re.I)
LOGIN_PATH = re.compile(r"log-?in|sign-?in|auth|session", re.I)


class SignInFailed(Exception):
    """Plain-English reason the test account couldn't sign in."""


def sign_in(browser: Browser, base_url: str, login_url: str, username: str, password: str, policy=None) -> dict:
    url = urljoin(base_url, login_url or "login")
    if policy is not None and not policy.allows(url):
        raise SignInFailed(f"the sign-in page {url} is outside the app being tested")
    context = browser.new_context(viewport={"width": 1280, "height": 800}, extra_http_headers=AGENT_HEADER)
    try:
        page = context.new_page()
        page.goto(url, wait_until="load")
        secret = page.locator("input[type='password']:visible").first
        if not secret.count():
            raise SignInFailed(f"no password box on {urlparse(page.url).path}")
        user = next((page.locator(f"{sel}:visible").first for sel in USER_FIELDS
                     if page.locator(f"{sel}:visible").count()), None)
        if user is None:
            raise SignInFailed("no email or username box next to the password")
        user.fill(username)
        secret.fill(password)
        before = page.url
        button = next((page.locator(f"{sel}:visible").first for sel in SUBMIT if page.locator(f"{sel}:visible").count()),
                      page.get_by_role("button", name=re.compile(r"sign in|log ?in|continue", re.I)).first)
        try:
            button.click(timeout=3000)
        except PlaywrightError:
            secret.press("Enter")
        try:
            page.wait_for_url(lambda u: u != before, timeout=8000)
        except PlaywrightError:
            pass
        try:
            page.wait_for_load_state("networkidle", timeout=5000)
        except PlaywrightError:
            pass
        still_there = page.locator("input[type='password']:visible").count() and LOGIN_PATH.search(urlparse(page.url).path)
        if still_there:
            raise SignInFailed("still on the sign-in page afterwards; check the test account's email and password")
        return context.storage_state()
    finally:
        context.close()


class SignedInBrowser:
    """Wraps a Browser. Mapping runs signed in; each test step list gets a signed-in browser only when it
    touches a page or endpoint behind the login, so every other test still starts in a truly fresh browser
    (one shared account would otherwise share one cart between all the testers)."""

    signed_in = True

    def __init__(self, browser: Browser, state: dict):
        self._browser, self._state = browser, state
        self.private: set[str] = set()     # routes that need sign-in

    def new_context(self, **kwargs):
        kwargs.setdefault("storage_state", self._state)
        return self._browser.new_context(**kwargs)

    def context_for(self, steps: list[dict], **kwargs):
        routes = {route_template(urlparse(s["path"]).path or "/") for s in steps if isinstance(s.get("path"), str)}
        if routes & self.private:
            return self.new_context(**kwargs)
        return self._browser.new_context(**kwargs)

    def find_private(self, pw, base_url: str, paths) -> set[str]:
        """Ask each path without signing in: a sign-in redirect, 401 or 403 means it's behind the login."""
        api = pw.request.new_context(extra_http_headers=AGENT_HEADER)
        try:
            for path in paths:
                try:
                    resp = api.get(urljoin(base_url, path), max_redirects=0, timeout=8000)
                except PlaywrightError:
                    continue
                where = urlparse(resp.headers.get("location", "")).path
                if resp.status in (401, 403) or (300 <= resp.status < 400 and LOGIN_PATH.search(where)):
                    self.private.add(route_template(urlparse(path).path or "/"))
        finally:
            api.dispose()
        return self.private

    def __getattr__(self, name):
        return getattr(self._browser, name)


class _SignedInRequest:
    def __init__(self, request, state: dict):
        self._request, self._state = request, state

    def new_context(self, **kwargs):
        kwargs.setdefault("storage_state", self._state)
        return self._request.new_context(**kwargs)

    def __getattr__(self, name):
        return getattr(self._request, name)


class SignedInPlaywright:
    """Wraps Playwright so API request contexts carry the same sign-in cookies."""

    def __init__(self, pw, state: dict):
        self._pw = pw
        self.request = _SignedInRequest(pw.request, state)

    def __getattr__(self, name):
        return getattr(self._pw, name)
