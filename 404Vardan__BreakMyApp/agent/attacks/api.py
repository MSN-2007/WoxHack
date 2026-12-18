"""API attacker: the hidden layer. Malformed requests to every endpoint in the API description."""
from __future__ import annotations

import re

from ..models import AppModel, Attack
from ..util import short
from .common import in_scope

VALUES = {
    "integer": [99999, -1, 0, 10**12, "abc", None],
    "number": [-1.5, 0, 1e15, "abc", None],
    "string": ["", "A" * 5000, "<script>alert(1)</script>", None, 123],
    "boolean": ["yes", None],
}
STATEFUL = re.compile(r"cart|basket|bag", re.I)


def example(prop: dict):
    for key in ("example", "default"):
        if key in prop:
            return prop[key]
    if prop.get("enum"):
        return prop["enum"][0]
    if prop.get("format") == "email":
        return "test@example.com"
    return {"integer": 1, "number": 1.0, "boolean": True, "array": [], "object": {}}.get(prop.get("type"), "test")


def plan(model: AppModel, scope) -> list[Attack]:
    attacks = []
    for e in model.endpoints:
        endpoint = f"{e['method']} {e['path']}"
        if e["method"] == "DELETE" or not in_scope(endpoint, scope):
            continue  # never delete data
        props, required = e["props"], e["required"]
        valid_body = {k: example(v) for k, v in props.items() if k in required} if props else None
        valid_path = e["path"]
        for p in e["path_params"]:
            valid_path = valid_path.replace("{" + p["name"] + "}", "1")
        cases = []
        if not e["path_params"] and not props:
            cases.append(("called normally", None, valid_path, valid_body))
        for p in e["path_params"]:
            for value in VALUES.get(p.get("schema", {}).get("type", "string"), VALUES["string"]):
                if value is not None:
                    cases.append((f"{p['name']} = {short(value)}", p["name"],
                                  e["path"].replace("{" + p["name"] + "}", str(value)), valid_body))
        for name, prop in props.items():
            for value in VALUES.get(prop.get("type", "string"), VALUES["string"]):
                cases.append((f"{name} = {short(value)}", name, valid_path, {**(valid_body or {}), name: value}))
            if name in required:
                cases.append((f"{name} is missing", name, valid_path,
                              {k: v for k, v in (valid_body or {}).items() if k != name}))

        check_cart = model.commerce and model.catalogue_path and model.cart_path and \
            e["method"] in ("POST", "PUT", "PATCH") and STATEFUL.search(e["path"])
        for n, (label, field, path, body) in enumerate(cases):
            step = {"kind": "api", "method": e["method"], "path": path}
            if body is not None:
                step["json"] = body
            steps = [step]
            if check_cart:
                steps += [{"kind": "json", "name": "cart", "path": model.cart_path},
                          {"kind": "json", "name": "catalogue", "path": model.catalogue_path}]
            narration = f"Sending {len(cases)} malformed request(s) to {endpoint}" if n == 0 else ""
            attacks.append(Attack("api", "api_fuzz", endpoint, field, narration, steps,
                                  {"case": label, "endpoint": endpoint}, quiet=n > 0))
    return attacks
