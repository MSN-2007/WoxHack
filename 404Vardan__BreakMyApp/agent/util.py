"""Small helpers shared by every part of the agent."""
from __future__ import annotations

import re
from urllib.parse import urlparse

PERSONAS = {
    "scout": {"name": "Scout", "colour": "#22d3ee"},
    "hacker": {"name": "Hacker", "colour": "#8b5cf6"},
    "impatient": {"name": "Impatient User", "colour": "#f59e0b"},
    "grandparent": {"name": "Confused Grandparent", "colour": "#ec4899"},
    "api": {"name": "API Attacker", "colour": "#8b5cf6"},
    "promise": {"name": "Promise Checker", "colour": "#3ddc84"},
}


def path_of(url: str) -> str:
    parts = urlparse(url)
    return (parts.path or "/") + (f"?{parts.query}" if parts.query else "")


def _is_id(segment: str) -> bool:
    if segment.isdigit():
        return True
    return len(segment) >= 6 and any(c.isdigit() for c in segment) and segment.replace("-", "").isalnum()


def route_template(path: str) -> str:
    """/products/2 and /products/3 are the same screen: both become /products/{id}."""
    path = path.split("?")[0] or "/"
    parts = ["{id}" if _is_id(p) else p for p in path.split("/")]
    return "/".join(parts) or "/"


def match_endpoint(method: str, path: str, templates: list[str]) -> str:
    """Turn 'GET /api/products/99999' into 'GET /api/products/{pid}' using the API description."""
    path = path.split("?")[0]
    for template in templates:
        t_method, t_path = template.split(" ", 1)
        if t_method != method.upper():
            continue
        pattern = "^" + re.sub(r"\\\{[^/]+?\\\}", "[^/]+", re.escape(t_path)) + "$"
        if re.match(pattern, path):
            return template
    return f"{method.upper()} {route_template(path)}"


def short(value, limit: int = 32) -> str:
    text = value if isinstance(value, str) else repr(value)
    if len(text) > limit:
        text = text[: limit - 3] + "..."
    return text


def describe_value(value) -> str:
    if value == "":
        return "nothing"
    if isinstance(value, str) and len(value) >= 1000:
        return f"{len(value):,} characters"
    return f'"{short(value)}"' if isinstance(value, str) else short(value)
