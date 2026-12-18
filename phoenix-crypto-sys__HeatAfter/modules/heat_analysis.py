"""Heat exposure, anomaly, and duration analysis functions."""

import pandas as pd


def compute_heat_metrics(df: pd.DataFrame, temp_col: str = "temperature_c") -> pd.DataFrame:
    """Compute baseline heat exposure summary columns on an input DataFrame."""
    result = df.copy()
    if temp_col in result.columns:
        baseline = result[temp_col].mean()
        result["temp_anomaly_c"] = result[temp_col] - baseline
    return result
