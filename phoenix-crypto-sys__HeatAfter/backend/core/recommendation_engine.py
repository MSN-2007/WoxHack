"""Score-driven recommendation engine for HeatAfter scenario guidance."""

from typing import Any, Dict, List, Optional

from backend.config import RiskWeightsConfig, settings


SECTOR_ACTIONS = {
    "power": [
        "Prioritize feeder monitoring during peak heat hours.",
        "Prepare backup electricity for critical municipal and cooling services.",
        "Monitor peak cooling and air-conditioning demand trajectories.",
    ],
    "water": [
        "Prioritize pumping continuity and power backup at distribution stations.",
        "Prepare emergency water distribution tankers for stressed neighborhoods.",
        "Monitor storage reservoir levels and supply pressure.",
    ],
    "transport": [
        "Identify heat-exposed road corridors and transit hubs.",
        "Prioritize emergency route accessibility for ambulances and response vehicles.",
        "Monitor public transport infrastructure and shaded waiting capacity.",
    ],
    "hospital": [
        "Prepare heat-illness response and emergency triage capacity.",
        "Prioritize hospital backup power and cooling continuity.",
        "Monitor healthcare access risks linked to surrounding transport stress.",
    ],
}

DISCLAIMER = (
    "Conditional scenario guidance for preparedness planning only; not an official government "
    "directive and does not guarantee prevention of infrastructure outages."
)


def build_zone_recommendation(
    zone_name: str,
    zone_slug: str,
    final_stress: Dict[str, float],
    risk_summary: Dict[str, Any],
    cascade_summary: Dict[str, Any],
    cfg: Optional[RiskWeightsConfig] = None,
) -> Dict[str, Any]:
    """Generate actionable, score-grounded recommendations for one zone."""
    weights = cfg or settings.risk_weights
    threshold = weights.sector_high_stress_threshold

    sector_scores = {
        "power": final_stress["power_stress"],
        "water": final_stress["water_stress"],
        "transport": final_stress["transport_stress"],
        "hospital": final_stress["hospital_stress"],
    }
    ordered_sectors = sorted(sector_scores.items(), key=lambda kv: kv[1], reverse=True)
    elevated = [(name, score) for name, score in ordered_sectors if score >= threshold]

    if not elevated:
        top_name, top_score = ordered_sectors[0]
        triggering = [f"{top_name}_stress={top_score:.2f} (highest relative sector)"]
        explanation = (
            f"Overall risk is {risk_summary['risk_level']} ({risk_summary['risk_score']:.2f}); "
            f"no sector exceeds the {threshold:.2f} alert threshold, with highest pressure in {top_name} ({top_score:.2f})."
        )
        recommended_actions = [
            f"Maintain routine monitoring and readiness focused on {top_name} indicators.",
            SECTOR_ACTIONS[top_name][0],
        ]
        sector_actions = [
            {
                "sector": top_name,
                "stress_score": round(top_score, 4),
                "actions": SECTOR_ACTIONS[top_name],
            }
        ]
    else:
        triggering = [f"{name}_stress={score:.2f} (>={threshold:.2f})" for name, score in elevated]
        if cascade_summary["effective_cascade_strength"] > 0:
            triggering.append(
                f"cascade_strength={cascade_summary['effective_cascade_strength']:.2f}"
            )
        explanation = (
            f"{risk_summary['risk_level'].capitalize()} composite risk ({risk_summary['risk_score']:.2f}) "
            f"triggered by elevated stress in {', '.join(f'{n} ({s:.2f})' for n, s in elevated)}."
        )
        recommended_actions = []
        for name, _ in elevated:
            recommended_actions.append(SECTOR_ACTIONS[name][0])
            recommended_actions.append(SECTOR_ACTIONS[name][1])
        sector_actions = [
            {
                "sector": name,
                "stress_score": round(score, 4),
                "actions": SECTOR_ACTIONS[name],
            }
            for name, score in elevated
        ]

    return {
        "zone": zone_name,
        "zone_slug": zone_slug,
        "priority": risk_summary["risk_level"],
        "risk_score": risk_summary["risk_score"],
        "triggering_risk_factors": triggering,
        "explanation": explanation,
        "recommended_actions": recommended_actions,
        "sector_actions": sector_actions,
        "disclaimer": DISCLAIMER,
    }


def generate_recommendations_for_zones(
    evaluated_items: List[Dict[str, Any]],
    cfg: Optional[RiskWeightsConfig] = None,
) -> List[Dict[str, Any]]:
    """Generate priority recommendations matching ranked zone outputs."""
    return [
        build_zone_recommendation(
            zone_name=item["zone"],
            zone_slug=item["zone_slug"],
            final_stress=item["final_stress"],
            risk_summary=item["risk"],
            cascade_summary=item["cascade"],
            cfg=cfg,
        )
        for item in evaluated_items
    ]
