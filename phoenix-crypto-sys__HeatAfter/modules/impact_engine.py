"""Post-heatwave impact modeling and composite risk scoring."""

import pandas as pd


def estimate_heat_impact(
    df: pd.DataFrame,
    heat_col: str = "temp_anomaly_c",
    vulnerability_col: str = "vulnerability_index",
) -> pd.DataFrame:
    """Compute a normalized heat impact score from exposure and vulnerability."""
    result = df.copy()
    if heat_col in result.columns and vulnerability_col in result.columns:
        result["impact_score"] = result[heat_col].clip(lower=0) * result[vulnerability_col]
    return result
