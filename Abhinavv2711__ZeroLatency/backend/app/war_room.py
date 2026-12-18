from __future__ import annotations

import hashlib
from typing import Any, Dict, List

from .models import Round, RiskItem


def _score(seed_text: str) -> int:
    digest = hashlib.sha256(seed_text.encode("utf-8")).hexdigest()
    return 35 + (int(digest[:8], 16) % 16)


def build_war_room(payload: Any) -> Dict[str, Any]:
    project = (payload.project_name or "this project").strip()
    idea = (payload.idea_summary or "").strip()
    surface = payload.target_url or payload.api_spec_url or "the public surface"

    digest = hashlib.sha256(f"{project}|{idea}|{surface}".encode("utf-8")).hexdigest()
    score = _score(f"{project}|{idea}|{surface}")

    rounds: List[Round] = [
        Round(
            round=1,
            persona="Red-Teamer",
            critique=(
                f"Threat model for '{project}': unauthenticated callers can reach {surface} "
                "and supply unvalidated input. Assume every request body, query parameter, "
                "and file upload is hostile; without strict schemas, authorization checks, "
                "and rate limits this becomes an account takeover or data exfiltration path."
            ),
            severity="critical",
            source_note=f"Inferred attack surface from idea summary and target: {surface}",
        ),
        Round(
            round=2,
            persona="Systems Architect",
            critique=(
                f"Architecture review for '{project}': the described flow "
                f"('{idea[:140]}') has no explicit failure isolation, retry/backoff policy, "
                "or data-consistency boundary. A slow downstream dependency will cascade into "
                "the request path and create correlated outages."
            ),
            severity="high",
            source_note="Derived from architecture-level assumptions in the submitted idea.",
        ),
        Round(
            round=3,
            persona="Market Critic",
            critique=(
                f"Market lens for '{project}': trust is the product. A single public "
                "credential leak or visible outage on the landing flow destroys adoption "
                "faster than a missing feature. Harden onboarding and error states before "
                "investing in growth."
            ),
            severity="medium",
            source_note="Qualitative risk based on stated product positioning.",
        ),
    ]

    risks: List[RiskItem] = [
        RiskItem(
            id="risk-1",
            target=f"{surface} authentication boundary",
            hypothesis="Unauthenticated requests can access protected routes or API actions.",
            status="pending",
        ),
        RiskItem(
            id="risk-2",
            target=f"{surface} input validation",
            hypothesis="Malicious payloads pass through unvalidated fields into storage or downstream services.",
            status="pending",
        ),
        RiskItem(
            id="risk-3",
            target=f"{project} error handling",
            hypothesis="Unhandled errors leak stack traces or internal implementation details to clients.",
            status="pending",
        ),
    ]

    return {
        "hardened_score": score,
        "rounds": [r.model_dump() for r in rounds],
        "risk_checklist": [r.model_dump() for r in risks],
        "seed": digest[:12],
    }
