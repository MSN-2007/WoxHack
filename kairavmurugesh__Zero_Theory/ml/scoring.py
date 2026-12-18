"""Multi-finding urgency scoring for Triax."""

from dataclasses import dataclass
from typing import Mapping


@dataclass(frozen=True)
class FindingPolicy:
    warning_threshold: float
    critical_threshold: float | None
    severity_weight: float
    maximum_score: float


FINDING_POLICIES = {
    "Pneumothorax": FindingPolicy(0.45, 0.50, 1.0, 100.0),
    "Edema": FindingPolicy(0.60, None, 0.90, 74.0),
    "Effusion": FindingPolicy(0.60, None, 0.85, 74.0),
    "Consolidation": FindingPolicy(0.60, None, 0.75, 68.0),
}


def _clamp(value: float) -> float:
    return max(0.0, min(float(value), 1.0))


def _finding_urgency(
    model_score: float,
    policy: FindingPolicy,
) -> float:
    model_score = _clamp(model_score)

    if model_score < policy.warning_threshold:
        urgency = (
            39.0
            * (model_score / policy.warning_threshold)
            * policy.severity_weight
        )
    else:
        evidence = (
            (model_score - policy.warning_threshold)
            / (1.0 - policy.warning_threshold)
        )

        urgency = (
            40.0 + 60.0 * evidence**0.8
        ) * policy.severity_weight

    return min(urgency, policy.maximum_score)


def score_predictions(model_scores: Mapping[str, float]) -> dict:
    """Select the most urgent supported finding."""

    candidates = []

    for finding, policy in FINDING_POLICIES.items():
        confidence = _clamp(model_scores.get(finding, 0.0))
        urgency = _finding_urgency(confidence, policy)

        candidates.append({
            "finding": finding,
            "confidence": confidence,
            "urgency": urgency,
            "policy": policy,
        })

    top = max(candidates, key=lambda item: item["urgency"])

    finding = top["finding"]
    confidence = top["confidence"]
    urgency_score = top["urgency"]
    policy = top["policy"]

    if confidence < policy.warning_threshold:
        priority_tier = "LOW"
        top_finding = "No prioritized finding"
        ai_summary = (
            "No supported urgent finding exceeded the prioritization "
            "threshold. Retained in the routine review queue."
        )

    elif (
        policy.critical_threshold is not None
        and confidence >= policy.critical_threshold
        and urgency_score >= 75
    ):
        priority_tier = "CRITICAL"
        top_finding = finding
        ai_summary = (
            f"{finding} flagged ({confidence:.0%} model score). "
            "Prioritized for immediate radiologist review."
        )

    else:
        priority_tier = "MEDIUM"
        top_finding = finding
        ai_summary = (
            f"Potential {finding} flagged "
            f"({confidence:.0%} model score). "
            "Prioritized for earlier radiologist review."
        )

    return {
        "top_finding": top_finding,
        "confidence": round(confidence, 4),
        "urgency_score": round(urgency_score, 1),
        "priority_tier": priority_tier,
        "ai_summary": ai_summary,
    }