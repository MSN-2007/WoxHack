"""Heat scenario evaluation engine supporting target temperatures, deltas, and presets."""

from dataclasses import dataclass
from typing import Optional

from backend.config import settings


TARGET_TEMP_PRESETS = {
    "43c": 43.0,
    "45c": 45.0,
    "47c": 47.0,
}

DELTA_TEMP_PRESETS = {
    "baseline": 0.0,
    "+1c": 1.0,
    "+2c": 2.0,
    "+3c": 3.0,
}


@dataclass(frozen=True)
class HeatScenarioContext:
    """Evaluated hypothetical temperature scenario for one zone."""

    scenario_name: str
    base_temp_c: float
    delta_temp_c: float
    effective_temp_c: float
    heat_intensity: float
    temperature_concept: str
    disclaimer: str


def normalize_heat_intensity(effective_temp_c: float) -> float:
    """Normalize effective scenario temperature into [0, 1] for map heatmap rendering."""
    low = 35.0
    high = 50.0
    return max(0.0, min(1.0, (effective_temp_c - low) / (high - low)))


def validate_target_temp(target_temp_c: float) -> float:
    """Ensure absolute scenario target temperature stays within configured sanity bounds."""
    low = settings.provenance.min_temp_c
    high = settings.provenance.max_temp_c
    if not (low <= target_temp_c <= high):
        raise ValueError(
            f"target_temp_c={target_temp_c} outside supported scenario bounds [{low}, {high}] °C."
        )
    return float(target_temp_c)


def validate_delta_temp(delta_temp_c: float) -> float:
    """Ensure relative temperature perturbation stays within configured bounds."""
    low = settings.provenance.min_delta_temp_c
    high = settings.provenance.max_delta_temp_c
    if not (low <= delta_temp_c <= high):
        raise ValueError(
            f"delta_temp_c={delta_temp_c} outside supported scenario bounds [{low}, {high}] °C."
        )
    return float(delta_temp_c)


def resolve_scenario_label(
    target_temp_c: Optional[float],
    delta_temp_c: Optional[float],
    scenario_name: Optional[str] = None,
) -> str:
    """Return a clean human-readable label for the conditional scenario."""
    if scenario_name and scenario_name.strip():
        return scenario_name.strip()
    if target_temp_c is not None:
        return f"{target_temp_c:g}°C what-if scenario"
    dt = 0.0 if delta_temp_c is None else delta_temp_c
    if abs(dt) < 1e-9:
        return "baseline"
    sign = "+" if dt > 0 else ""
    return f"{sign}{dt:g}°C scenario"


def evaluate_heat_scenario(
    base_temp_c: float,
    target_temp_c: Optional[float] = None,
    delta_temp_c: Optional[float] = None,
    scenario_name: Optional[str] = None,
) -> HeatScenarioContext:
    """Compute conditional scenario temperature without mutating canonical baseline temp_c."""
    if target_temp_c is not None:
        validated_target = validate_target_temp(target_temp_c)
        effective_temp = round(validated_target, 4)
        computed_delta = round(effective_temp - base_temp_c, 4)
    else:
        dt = 0.0 if delta_temp_c is None else validate_delta_temp(delta_temp_c)
        computed_delta = dt
        effective_temp = round(base_temp_c + dt, 4)
        validate_target_temp(effective_temp)

    label = resolve_scenario_label(target_temp_c, computed_delta, scenario_name)
    return HeatScenarioContext(
        scenario_name=label,
        base_temp_c=base_temp_c,
        delta_temp_c=computed_delta,
        effective_temp_c=effective_temp,
        heat_intensity=round(normalize_heat_intensity(effective_temp), 4),
        temperature_concept=settings.provenance.temperature_concept,
        disclaimer=(
            f"{settings.provenance.temperature_disclaimer} "
            "Results are conditional scenario simulations, not weather forecasts."
        ),
    )
