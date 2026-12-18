"""Directed acyclic cascade engine modeling cross-sector chain reactions without circular loops."""

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from backend.config import CascadeDependencyConfig, settings
from backend.core.impact_engine import DirectImpactResult, clamp01


@dataclass(frozen=True)
class CascadeResult:
    """Indirect chain-reaction impacts and final bounded sector stress scores."""

    incoming_dependency_effects: Dict[str, List[Dict[str, Any]]]
    additional_cascade_stress: Dict[str, float]
    final_stress: Dict[str, float]
    baseline_cascade_strength: float
    dynamic_cascade_delta: float
    effective_cascade_strength: float
    dependency_impacts: List[Dict[str, Any]]
    dependency_chain_explanation: str


def _propagate_edge(source_delta: float, coeff: float, target_current: float) -> float:
    """Propagate a single DAG dependency edge smoothly within [0, 1] bounds."""
    if abs(source_delta) < 1e-12 or coeff <= 0.0:
        return 0.0
    if source_delta > 0.0:
        headroom = max(0.0, 1.0 - target_current)
        return min(headroom, source_delta * coeff * headroom)
    return max(-target_current, source_delta * coeff * target_current)


def compute_cascade_impacts(
    direct_result: DirectImpactResult,
    baseline_cascade_strength: float,
    cascade_cfg: Optional[CascadeDependencyConfig] = None,
    cascade_multiplier: float = 1.0,
) -> CascadeResult:
    """
    Propagate indirect stress in topological DAG order to prevent circular feedback loops:
      1. Heat + Grid Shock -> Electricity (direct)
      2. Electricity -> Water pumping & distribution
      3. Electricity -> Transportation systems
      4. Electricity + Water + Transportation -> Healthcare capacity & emergency access
    """
    cfg = cascade_cfg or settings.cascade

    d_power = direct_result.direct_delta["power_stress"]
    d_water = direct_result.direct_delta["water_stress"]
    d_transport = direct_result.direct_delta["transport_stress"]

    s_water = direct_result.direct_stress["water_stress"]
    s_transport = direct_result.direct_stress["transport_stress"]
    s_hospital = direct_result.direct_stress["hospital_stress"]

    dependencies: List[Dict[str, Any]] = []
    incoming: Dict[str, List[Dict[str, Any]]] = {
        "power": [],
        "water": [],
        "transport": [],
        "hospital": [],
    }

    def _record(from_sec: str, to_sec: str, eff_coeff: float, added: float, text: str) -> None:
        edge = {
            "from_sector": from_sec,
            "to_sector": to_sec,
            "coefficient": round(eff_coeff, 4),
            "added_stress": round(added, 6),
            "explanation": text,
        }
        dependencies.append(edge)
        incoming[to_sec].append(edge)

    # Edge 1: Electricity -> Water
    c_pw_coeff = cfg.power_to_water * cascade_multiplier
    c_power_water = _propagate_edge(d_power, c_pw_coeff, s_water)
    if abs(c_power_water) > 1e-9:
        _record(
            "power",
            "water",
            c_pw_coeff,
            c_power_water,
            f"Electricity stress change ({d_power:+.4f}) pressures water pumping & distribution ({c_power_water:+.4f}).",
        )

    # Edge 2: Electricity -> Transportation
    c_pt_coeff = cfg.power_to_transport * cascade_multiplier
    c_power_transport = _propagate_edge(d_power, c_pt_coeff, s_transport)
    if abs(c_power_transport) > 1e-9:
        _record(
            "power",
            "transport",
            c_pt_coeff,
            c_power_transport,
            f"Electricity stress change ({d_power:+.4f}) affects powered transit & traffic signals ({c_power_transport:+.4f}).",
        )

    total_water_delta = d_water + c_power_water
    total_transport_delta = d_transport + c_power_transport

    # Edge 3: Electricity -> Healthcare
    c_ph_coeff = cfg.power_to_hospital * cascade_multiplier
    c_power_hosp = _propagate_edge(d_power, c_ph_coeff, s_hospital)
    hospital_running = clamp01(s_hospital + c_power_hosp)
    if abs(c_power_hosp) > 1e-9:
        _record(
            "power",
            "hospital",
            c_ph_coeff,
            c_power_hosp,
            f"Electricity stress change ({d_power:+.4f}) increases hospital backup power & cooling strain ({c_power_hosp:+.4f}).",
        )

    # Edge 4: Water -> Healthcare
    c_wh_coeff = cfg.water_to_hospital * cascade_multiplier
    c_water_hosp = _propagate_edge(total_water_delta, c_wh_coeff, hospital_running)
    hospital_running = clamp01(hospital_running + c_water_hosp)
    if abs(c_water_hosp) > 1e-9:
        _record(
            "water",
            "hospital",
            c_wh_coeff,
            c_water_hosp,
            f"Combined water strain ({total_water_delta:+.4f}) increases hospital sanitation & cooling-water risk ({c_water_hosp:+.4f}).",
        )

    # Edge 5: Transportation -> Healthcare
    c_th_coeff = cfg.transport_to_hospital * cascade_multiplier
    c_transport_hosp = _propagate_edge(total_transport_delta, c_th_coeff, hospital_running)
    if abs(c_transport_hosp) > 1e-9:
        _record(
            "transport",
            "hospital",
            c_th_coeff,
            c_transport_hosp,
            f"Combined transport disruption ({total_transport_delta:+.4f}) restricts emergency access & ambulance mobility ({c_transport_hosp:+.4f}).",
        )

    additional_cascade_stress = {
        "power_stress": 0.0,
        "water_stress": c_power_water,
        "transport_stress": c_power_transport,
        "hospital_stress": c_power_hosp + c_water_hosp + c_transport_hosp,
    }

    final_stress = {
        key: clamp01(direct_result.direct_stress[key] + additional_cascade_stress[key])
        for key in direct_result.direct_stress
    }

    cumulative_indirect = sum(additional_cascade_stress.values())
    dynamic_cascade_delta = cumulative_indirect * cfg.cascade_strength_scale
    effective_cascade_strength = clamp01(baseline_cascade_strength + dynamic_cascade_delta)

    if not dependencies:
        chain_text = (
            f"No additional dynamic cascade triggered above baseline "
            f"(baseline cascade_strength={baseline_cascade_strength:.2f})."
        )
    else:
        chain_text = (
            f"Topological cascade (Heat/Grid -> Power [{d_power:+.3f}] -> Water [{c_power_water:+.3f}] "
            f"& Transport [{c_power_transport:+.3f}] -> Healthcare [{additional_cascade_stress['hospital_stress']:+.3f}]); "
            f"effective cascade strength {baseline_cascade_strength:.2f} -> {effective_cascade_strength:.3f}."
        )

    return CascadeResult(
        incoming_dependency_effects=incoming,
        additional_cascade_stress=additional_cascade_stress,
        final_stress=final_stress,
        baseline_cascade_strength=baseline_cascade_strength,
        dynamic_cascade_delta=dynamic_cascade_delta,
        effective_cascade_strength=effective_cascade_strength,
        dependency_impacts=dependencies,
        dependency_chain_explanation=chain_text,
    )
