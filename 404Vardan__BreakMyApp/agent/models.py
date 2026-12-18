"""The agent's data: attacks, rule violations, and what the Scout learned about the app.

Steps are plain dicts so they can be saved to JSON and replayed exactly. Kinds:
  goto {path}                  fill {locator, value, field, label}   click / dblclick {locator, label}
  press {key}                  reload / back / wait {ms}             snapshot   (read the current page)
  inspect {path}               open a page and read it
  api {method, path, json?}    call an endpoint directly
  json {name, path}            GET an endpoint and keep its JSON for the rules
  count {path}                 GET a list endpoint and count its records
Any step may carry "narration", the plain-English caption shown live.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field


@dataclass
class Attack:
    persona: str                 # hacker, impatient, grandparent, api, scout
    kind: str                    # value, coupon_stack, double_submit, empty_submit, wrong_data, api_fuzz, load
    target: str                  # form id ("/products/{id}#Add to cart") or endpoint ("POST /api/cart")
    field: str | None            # the input or API field being attacked, if any
    narration: str
    steps: list[dict]
    meta: dict = field(default_factory=dict)
    quiet: bool = False          # don't caption each step (used for the many API requests)

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "Attack":
        return cls(**data)


@dataclass
class Violation:
    rule: str
    location: str                # route template or "METHOD /path"
    field: str | None
    evidence: str
    data: dict = field(default_factory=dict)
    step_index: int | None = None  # replays can stop after this step

    @property
    def signature(self) -> str:
        return f"{self.rule}|{self.location}|{self.field or ''}"


@dataclass
class AppModel:
    """Everything the Scout found. Shared by every attacker and by the rules."""
    base_url: str
    pages: dict[str, dict] = field(default_factory=dict)       # path -> facts (title, status, fields, links, text)
    forms: list[dict] = field(default_factory=list)            # grouped inputs with their submit button
    endpoints: list[dict] = field(default_factory=list)        # from the API description
    collections: list[str] = field(default_factory=list)       # GET endpoints that return lists (for duplicate counting)
    catalogue_path: str | None = None                          # GET endpoint listing products with prices
    cart_path: str | None = None                               # GET endpoint returning the cart
    state_pages: list[str] = field(default_factory=list)       # pages that show stored state (cart, basket)
    warmup: list[dict] = field(default_factory=list)           # steps that put something in the cart
    promo_codes: list[str] = field(default_factory=list)
    commerce: bool = False
    baseline: dict[str, str] = field(default_factory=dict)     # route -> page text before any attack
    nodes: dict[str, dict] = field(default_factory=dict)
    edges: dict[str, dict] = field(default_factory=dict)

    @property
    def endpoint_templates(self) -> list[str]:
        return [f"{e['method']} {e['path']}" for e in self.endpoints]

    def rule_context(self) -> dict:
        """The part of the model the rules need, small enough to save with a report for re-tests."""
        return {"commerce": self.commerce, "baseline": self.baseline,
                "endpoint_templates": self.endpoint_templates}
