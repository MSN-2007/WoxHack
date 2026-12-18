"""The three personalities and the API attacker. Each one turns the Scout's map into a list of attacks."""
from __future__ import annotations

import re

from . import api, grandparent, hacker, impatient

PERSONALITIES = {"hacker": hacker, "impatient": impatient, "grandparent": grandparent, "api": api}

# Mission scopes are keywords matched against form ids and endpoints, never DemoKart-specific URLs.
MISSIONS = {
    "full": {"label": "Full scan", "scope": None, "personas": ["hacker", "impatient", "grandparent", "api"]},
    "checkout": {"label": "Attack checkout", "scope": r"checkout|order|payment|place order",
                 "personas": ["hacker", "impatient", "grandparent", "api"]},
    "cart": {"label": "Attack cart", "scope": r"cart|basket|coupon|product",
             "personas": ["hacker", "impatient", "api"]},
    "signup": {"label": "Attack signup", "scope": r"sign.?up|register|account|create account",
               "personas": ["grandparent", "hacker"]},
}


def plan(model, mission_type: str, personas: list[str] | None):
    mission = MISSIONS.get(mission_type, MISSIONS["full"])
    scope = re.compile(mission["scope"], re.I) if mission["scope"] else None
    chosen = personas or mission["personas"]
    attacks = []
    for name in ["hacker", "impatient", "grandparent", "api"]:  # a fixed order keeps runs repeatable
        if name in chosen:
            attacks += PERSONALITIES[name].plan(model, scope)
    return attacks
