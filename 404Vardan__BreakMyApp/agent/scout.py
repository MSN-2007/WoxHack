"""The Scout maps the app: pages, links, forms, buttons, images and API endpoints.

It only reads. It never submits a form and only calls GET endpoints that take no
parameters. While it reads each page it also runs the passive checks: dead links,
missing images, JavaScript errors and server errors on load.
"""
from __future__ import annotations

import json
import re
from urllib.parse import urldefrag, urljoin, urlparse

from playwright.sync_api import Browser, Playwright
from playwright.sync_api import Error as PlaywrightError

from .events import Emitter
from .models import AppModel, Attack, Violation
from .auth import LOGIN_PATH, SIGN_OUT
from .config import AGENT_HEADER
from .policy import Policy
from .runner import IGNORED_CONSOLE, resolve
from .util import path_of, route_template

SPEC_LOCATIONS = ["/openapi.json", "/swagger.json", "/api/openapi.json", "/v3/api-docs", "/api/docs.json"]
TRACKING = re.compile(r"^(utm_|fbclid|gclid)")
PROMO = re.compile(r"\b(?:code|coupon|promo)\s*:?\s+([A-Z0-9]{4,20})\b", re.I)
ADD_TO_CART = re.compile(r"add to (cart|bag|basket)|buy now", re.I)
COUPON_FIELD = re.compile(r"coupon|promo|voucher|discount code", re.I)
STATE_PAGE = re.compile(r"/(cart|basket|bag)(/|$)", re.I)

# Reads one page: its inputs (each with the button that submits it), links and images.
FACTS_JS = r"""() => {
  const txt = s => (s || '').replace(/\s+/g, ' ').trim();
  const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const labelOf = el => (el.labels && el.labels.length) ? txt(el.labels[0].innerText) : txt(el.getAttribute('aria-label'));
  const locOf = el => {
    const label = labelOf(el);
    if (label) return {by: 'label', name: label};
    if (el.placeholder) return {by: 'placeholder', name: txt(el.placeholder)};
    if (el.id) return {by: 'css', value: '#' + CSS.escape(el.id)};
    if (el.name) return {by: 'css', value: `${el.tagName.toLowerCase()}[name="${el.name}"]`};
    return null;
  };
  const buttonName = b => txt(b.getAttribute('aria-label') || b.innerText || b.value);
  const submitFor = el => {
    const form = el.closest('form');
    if (form) {
      const b = form.querySelector('button:not([type=reset]), input[type=submit]');
      if (b) return b;
    }
    let node = el.parentElement;
    for (let depth = 0; node && depth < 4; depth++, node = node.parentElement) {
      const b = node.querySelector('button, input[type=submit]');
      if (b) return b;
    }
    return null;
  };
  const skip = ['hidden', 'submit', 'button', 'checkbox', 'radio', 'file', 'image', 'reset', 'range', 'color'];
  const fields = [...document.querySelectorAll('input, textarea')]
    .filter(el => !skip.includes(el.type) && visible(el))
    .map(el => {
      const b = submitFor(el);
      return {name: el.name || el.id || labelOf(el).toLowerCase(), label: labelOf(el) || el.placeholder || el.name || el.id,
              type: el.tagName === 'TEXTAREA' ? 'textarea' : (el.type || 'text'),
              required: el.required || el.getAttribute('aria-required') === 'true' || /\*\s*$/.test(labelOf(el)),
              min: el.getAttribute('min'), value: el.value, locator: locOf(el), submit: b ? buttonName(b) : null};
    })
    .filter(f => f.locator && f.submit);
  const links = [...document.querySelectorAll('a[href]')]
    .map(a => ({href: a.href, raw: a.getAttribute('href'), text: txt(a.innerText) || txt(a.getAttribute('aria-label')) || a.getAttribute('href')}));
  const images = [...document.images].map(i => ({src: i.currentSrc || i.src, broken: i.complete && i.naturalWidth === 0}));
  return {title: document.title, fields, links, images};
}"""


class Scout:
    def __init__(self, browser: Browser, playwright: Playwright, model: AppModel, policy: Policy, emitter: Emitter):
        self.browser = browser
        self.playwright = playwright
        self.model = model
        self.policy = policy
        self.emitter = emitter
        self.findings: list[tuple[Attack, Violation]] = []
        self.origin = urlparse(model.base_url).netloc
        # an app under a sub-path (example.com/campus/) is tested on its own: stay inside that path
        base_path = urlparse(model.base_url).path.rstrip("/")
        self.scope = base_path + "/" if base_path else "/"

    # ------------------------------------------------------------ map helpers

    def node(self, key: str, kind: str, label: str, status: str = "ok", source: str = "crawl", **meta) -> None:
        existing = self.model.nodes.get(key)
        node = {"key": key, "kind": kind, "label": label, "status": status, "source": source, "meta": meta}
        if existing:
            node["status"] = existing["status"] if status == "ok" else status
            node["meta"] = {**existing["meta"], **meta}
            node["source"] = existing["source"]
        self.model.nodes[key] = node
        self.emitter.emit("scout.node", **node)

    def edge(self, source: str, target: str, kind: str) -> None:
        key = f"{source}->{target}:{kind}"
        if key not in self.model.edges and source != target:
            self.model.edges[key] = {"key": key, "from": source, "to": target, "kind": kind}
            self.emitter.emit("scout.edge", **self.model.edges[key])

    def finding(self, violation: Violation, steps: list[dict], narration: str) -> None:
        attack = Attack("scout", "load", violation.location, violation.field, narration, steps)
        self.findings.append((attack, violation))

    # ------------------------------------------------------------ crawl

    def run(self) -> AppModel:
        self.emitter.say(f"Mapping {self.model.base_url}: following every link, with no test scripts")
        self.crawl([self.scope])
        self.read_api()
        self.understand(quiet=True)
        if self.model.warmup and self.model.state_pages:
            self.emitter.say("Putting one item in the cart to see the pages an empty cart hides")
            before = set(self.model.pages)
            self.crawl(list(self.model.state_pages), setup=self.model.warmup, revisit=True)
            new_pages = [p for p in self.model.pages if p not in before]
            if new_pages:
                self.emitter.say(f"A filled cart revealed {', '.join(new_pages)}. Opening those with an empty cart too")
                self.crawl(new_pages, follow=False, revisit=True, record=False)
        self.understand()
        return self.model

    def _normalise(self, href: str) -> str | None:
        url = urlparse(urldefrag(href)[0])
        if url.scheme not in ("http", "https") or url.netloc != self.origin:
            return None
        if self.scope != "/" and not (url.path or "/").startswith(self.scope):
            return None
        if getattr(self.browser, "signed_in", False) and SIGN_OUT.search(url.path):
            return None  # never sign the test account out mid-test
        query = "&".join(q for q in url.query.split("&") if q and not TRACKING.match(q))
        return (url.path or "/") + (f"?{query}" if query else "")

    def crawl(self, starts: list[str], setup: list[dict] | None = None, follow: bool = True,
              revisit: bool = False, record: bool = True) -> None:
        """Breadth-first crawl from starts. setup steps run first (e.g. put an item in the cart).
        revisit re-reads start pages already seen; record=False only runs the passive checks."""
        setup = setup or []
        context = self.browser.new_context(viewport={"width": 1280, "height": 800}, extra_http_headers=AGENT_HEADER)
        context.route("**/*", lambda route: route.continue_() if self.policy.allows(route.request.url)
                      else (self.policy.blocked.append({"url": route.request.url, "reason": "outside the allowed hosts"}),
                            route.abort("blockedbyclient")))
        page = context.new_page()
        events = {"errors": [], "server": [], "assets": [], "console": []}
        page.on("pageerror", lambda e: events["errors"].append(str(e).splitlines()[0]))
        page.on("console", lambda m: m.type == "error" and not m.text.startswith(IGNORED_CONSOLE)
                and events["console"].append(m.text))

        def on_response(r):
            if r.status >= 500:
                events["server"].append(f"{r.status} {r.request.method} {path_of(r.url)}")
            if r.request.resource_type in ("image", "stylesheet", "script", "font") and r.status >= 400 \
                    and urlparse(r.url).netloc == self.origin:
                events["assets"].append({"path": path_of(r.url), "status": r.status})
        page.on("response", on_response)

        if setup:
            try:
                for step in setup:
                    if step["kind"] == "goto":
                        page.goto(urljoin(self.model.base_url, step["path"]), wait_until="load")
                    elif step["kind"] == "fill":
                        resolve(page, step["locator"]).fill(str(step["value"]))
                    elif step["kind"] == "click":
                        resolve(page, step["locator"]).click()
                        page.wait_for_timeout(300)
                        page.wait_for_load_state("networkidle", timeout=4000)
            except PlaywrightError as exc:
                self.emitter.say(f"Couldn't fill the cart: {str(exc).splitlines()[0]}", kind="warn")
                context.close()
                return

        queue, queued, found_on, per_route = list(starts), set(starts) | set(self.model.pages), {}, {}
        limit = self.policy.config.max_pages + (len(starts) if revisit else 0)
        visited = 0
        while queue and visited < limit:
            path = queue.pop(0)
            route = route_template(path)
            if per_route.get(route, 0) >= 4:  # product-style pages: a few examples are enough
                continue
            for bucket in events.values():
                bucket.clear()
            try:
                self.policy.check_time()
                resp = page.goto(urljoin(self.model.base_url, path), wait_until="load")
                try:
                    page.wait_for_load_state("networkidle", timeout=4000)
                except PlaywrightError:
                    pass
            except PlaywrightError as exc:
                self.emitter.say(f"Couldn't open {path}: {str(exc).splitlines()[0]}", kind="warn")
                continue
            per_route[route] = per_route.get(route, 0) + 1
            visited += 1
            status = resp.status if resp else 0
            source = found_on.get(path)

            if status in (404, 410):
                self.node(route, "page", route, status="bug", http_status=status)
                if source:
                    self.edge(route_template(source[0]), route, "links_to")
                    self.emitter.say(f'Dead end: "{source[2]}" on {source[0]} leads to {path} (HTTP {status})',
                                     page=path, kind="bug")
                    steps = [*setup, {"kind": "goto", "path": source[0], "narration": f"Open {source[0]}"},
                             {"kind": "click", "locator": {"by": "css", "value": f"a[href={json.dumps(source[1])}]"},
                              "label": f'the "{source[2]}" link', "narration": f'Click "{source[2]}"'},
                             {"kind": "snapshot"}]
                    self.finding(Violation("DEAD_LINK", route, None, f"{path} answered HTTP {status}",
                                           {"status": status, "link_text": source[2], "from": source[0]},
                                           len(setup) + 2),
                                 steps, f'Follow the "{source[2]}" link')
                continue

            facts = page.evaluate(FACTS_JS)
            facts.update(status=status, text=page.inner_text("body"), route=route)
            landed = urlparse(page.url).path or "/"
            if landed != (urlparse(path).path or "/") and LOGIN_PATH.search(landed):
                facts["needs_sign_in"] = True     # sent to a sign-in page: this page is behind a login
                self.emitter.say(f"{path} needs sign-in (sent to {landed})", page=path)
            if record:
                self.model.pages[path] = facts
                self.model.baseline.setdefault(route, facts["text"])
            self.node(route, "page", route, title=facts["title"], http_status=status)
            if source:
                self.edge(route_template(source[0]), route, "links_to")
            self.emitter.say(f'Read {path} "{facts["title"]}": {len(facts["links"])} links, '
                             f'{len(facts["fields"])} inputs', page=path)
            if self.emitter.wants_frames:
                try:
                    self.emitter.frame(page.screenshot(type="jpeg", quality=55))
                except PlaywrightError:
                    pass

            load = [*setup, {"kind": "inspect", "path": path, "narration": f"Open {path}"}]
            at = len(setup)
            if status >= 500:
                self.finding(Violation("SERVER_ERROR", route, None, f"{path} answered HTTP {status}",
                                       {"status": status, "path": path}, at), load, f"Open {path}")
            for message in events["errors"]:
                self.emitter.say(f"JavaScript error on {path}: {message}", page=path, kind="bug")
                self.finding(Violation("JS_ERROR", route, None, f"Uncaught error on {path}: {message}",
                                       {"message": message, "path": path}, at), load, f"Open {path} directly")
            broken = {a["path"]: a["status"] for a in events["assets"]}
            for image in facts["images"]:
                if image["broken"] and urlparse(image["src"]).netloc == self.origin:
                    broken.setdefault(path_of(image["src"]), 404)
            for asset, code in broken.items():
                self.emitter.say(f"Missing file on {path}: {asset} (HTTP {code})", page=path, kind="bug")
                self.finding(Violation("BROKEN_ASSET", route, asset, f"{asset} on {path} answered HTTP {code}",
                                       {"asset": asset, "status": code, "path": path}, at), load, f"Open {path}")

            for link in (facts["links"] if follow else []):
                target = self._normalise(link["href"])
                if not target or target in queued:
                    continue
                if self.policy.skip_path(target):
                    self.policy.blocked.append({"url": target, "reason": "skipped: looks destructive or admin-only"})
                    continue
                queued.add(target)
                queue.append(target)
                found_on[target] = (path, link["raw"], link["text"] or link["raw"])
        if queue and record:
            for target in queue:
                self.policy.blocked.append({"url": target, "reason": "page budget used up"})
        context.close()

    # ------------------------------------------------------------ API description

    def read_api(self) -> None:
        api = self.playwright.request.new_context(extra_http_headers=AGENT_HEADER)
        try:
            spec, location = None, None
            # an app under a sub-path (example.com/campus/) may describe its own API there first
            nested = urlparse(self.model.base_url).path.strip("/")
            for location in ([loc.lstrip("/") for loc in SPEC_LOCATIONS] if nested else []) + SPEC_LOCATIONS:
                try:
                    resp = api.get(urljoin(self.model.base_url, location))
                    data = resp.json() if resp.ok else None
                except Exception:
                    data = None
                if isinstance(data, dict) and isinstance(data.get("paths"), dict):
                    spec = data
                    break
            if not spec:
                self.emitter.say("No API description found, so only the website will be attacked", kind="warn")
                return
            for path, ops in spec["paths"].items():
                if self.policy.skip_path(path):
                    continue
                for method, op in ops.items():
                    if method not in ("get", "post", "put", "patch", "delete"):
                        continue
                    params = [_resolve(spec, p) for p in op.get("parameters", [])]
                    schema = _resolve(spec, op.get("requestBody", {}).get("content", {})
                                      .get("application/json", {}).get("schema"))
                    props = {k: _resolve(spec, v) for k, v in (schema or {}).get("properties", {}).items()}
                    endpoint = {"method": method.upper(), "path": path,
                                "path_params": [p for p in params if p.get("in") == "path"],
                                "props": props, "required": (schema or {}).get("required", list(props))}
                    self.model.endpoints.append(endpoint)
                    key = f"{method.upper()} {path}"
                    self.node(key, "endpoint", key, source="api-description")
            self.emitter.say(f"Read the API description at {location}: {len(self.model.endpoints)} endpoints")

            for e in self.model.endpoints:  # safe reads: GET endpoints with no parameters
                if e["method"] != "GET" or e["path_params"] or "{" in e["path"]:
                    continue
                try:
                    data = api.get(urljoin(self.model.base_url, e["path"])).json()
                except Exception:
                    continue
                if isinstance(data, list):
                    self.model.collections.append(e["path"])
                    if data and isinstance(data[0], dict) and "price" in data[0] and "id" in data[0]:
                        self.model.catalogue_path = self.model.catalogue_path or e["path"]
                if isinstance(data, dict) and isinstance(data.get("items"), list) and STATE_PAGE.search(e["path"]):
                    self.model.cart_path = self.model.cart_path or e["path"]
        finally:
            api.dispose()

    # ------------------------------------------------------------ make sense of it

    def understand(self, quiet: bool = False) -> None:
        forms: dict[str, dict] = {}
        for path, facts in self.model.pages.items():
            route = facts["route"]
            for f in facts["fields"]:
                key = f"{route}#{f['submit']}"
                form = forms.setdefault(key, {"id": key, "page": path, "route": route, "submit": f["submit"],
                                              "fields": [], "kind": "generic"})
                if form["page"] != path:
                    continue  # same screen seen on another page: keep the first
                if all(existing["name"] != f["name"] for existing in form["fields"]):
                    form["fields"].append(f)
        for form in forms.values():
            labels = " ".join(f"{f['label']} {f['name']}" for f in form["fields"])
            if ADD_TO_CART.search(form["submit"]):
                form["kind"] = "add_to_cart"
            elif COUPON_FIELD.search(labels):
                form["kind"] = "coupon"
            elif re.search(r"search", labels + form["submit"], re.I):
                form["kind"] = "search"
            form["required"] = any(f["required"] for f in form["fields"])
            if not quiet:
                self.node(form["id"], "form", f"{form['submit']} ({form['route']})",
                          fields=[f["label"] for f in form["fields"]])
                self.edge(form["route"], form["id"], "contains")
        self.model.forms = list(forms.values())

        texts = " ".join(p["text"] for p in self.model.pages.values())
        self.model.commerce = bool(self.model.catalogue_path or re.search(r"₹\s*\d|\$\s*\d", texts)) and \
            any(f["kind"] == "add_to_cart" for f in self.model.forms)
        self.model.state_pages = [p for p in self.model.pages if STATE_PAGE.search(p)][:2]
        self.model.promo_codes = sorted({m.upper() for m in PROMO.findall(texts) if re.search(r"\d", m)})[:3]
        add = next((f for f in self.model.forms if f["kind"] == "add_to_cart"), None)
        if add:
            from .attacks.common import fill_steps  # local import: attacks depend on the scout's model
            self.model.warmup = [{"kind": "goto", "path": add["page"], "narration": f"Open {add['page']}"},
                                 *fill_steps(add), {"kind": "click", "locator": button(add), "label": add["submit"],
                                                    "narration": f'Click "{add["submit"]}" to put something in the cart'}]
        packs = ["universal", "forms"] + (["commerce"] if self.model.commerce else [])
        if not quiet:
            self.emitter.say(f"Map ready: {len(self.model.pages)} pages, {len(self.model.forms)} forms, "
                         f"{len(self.model.endpoints)} endpoints. Rule packs on: {', '.join(packs)}")


def button(form: dict) -> dict:
    return {"by": "role", "role": "button", "name": form["submit"]}


def _resolve(spec: dict, node, depth: int = 0):
    if not isinstance(node, dict) or depth > 6:
        return node or {}
    if "$ref" in node:
        target = spec
        for part in node["$ref"].lstrip("#/").split("/"):
            target = target.get(part, {})
        return _resolve(spec, target, depth + 1)
    if "allOf" in node and len(node["allOf"]) == 1:
        return _resolve(spec, node["allOf"][0], depth + 1)
    return node
