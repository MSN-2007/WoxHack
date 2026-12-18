"""Mitigation and intervention recommendation engine."""

import pandas as pd


def generate_recommendations(
    df: pd.DataFrame,
    impact_col: str = "impact_score",
    threshold: float = 0.7,
) -> list[dict[str, str]]:
    """Generate prioritized heat-mitigation recommendations for high-impact areas."""
    if impact_col not in df.columns or df.empty:
        return []

    flagged = df[df[impact_col] >= threshold]
    if flagged.empty:
        return [
            {
                "priority": "low",
                "action": "Continue routine heat monitoring and public cooling alerts.",
            }
        ]

    return [
        {
            "priority": "high",
            "action": f"Deploy targeted cooling interventions across {len(flagged)} high-impact zones.",
        }
    ]
