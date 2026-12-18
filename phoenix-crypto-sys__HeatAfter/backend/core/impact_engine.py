"""Direct infrastructure impact engine with separate heat and disruption drivers."""

from dataclasses import dataclass
from typing import Dict, Optional

from backend.config import SectorSensitivityConfig, settings
from backend.core.heat_engine import HeatScenarioContext


def clamp01(value: float) -> float:
    """Clamp normalized stress and risk metrics strictly within [0.0, 1.0]."""
    return max(0.0, min(1.0, value))


def _smooth_excess(temp_c: float, pivot_c: float, power: float = 1.2) -> float:
    """Continuous zero-floor excess function avoiding sudden threshold cliffs."""
    if temp_c <= pivot_c:
        return 0.0
    return (temp_c - pivot_c) ** power


def _apply_bounded_change(baseline_stress: float, raw_response: float) -> float:
    """Apply smooth headroom-attenuated stress delta keeping result within [0, 1]."""
    if abs(raw_response) < 1e-12:
        return 0.0
    if raw_response > 0.0:
        headroom = max(0.0, 1.0 - baseline_stress)
        return min(headroom, raw_response * headroom)
    return max(-baseline_stress, raw_response * baseline_stress)


@dataclass(frozen=True)
class DirectImpactResult:
    """Direct sector stresses prior to inter-sector cascade propagation."""

    baseline_stress: Dict[str, float]
    direct_heat_delta: Dict[str, float]
    disruption_shock_delta: Dict[str, float]
    direct_delta: Dict[str, float]
    direct_stress: Dict[str, float]
    driver_notes: Dict[str, str]


def compute_direct_impacts(
    baseline_power: float,
    baseline_water: float,
    baseline_transport: float,
    baseline_hospital: float,
    heat_ctx: HeatScenarioContext,
    grid_capacity_reduction_pct: float = 0.0,
    water_disruption_input: float = 0.0,
    transport_disruption_input: float = 0.0,
    sensitivity_cfg: Optional[SectorSensitivityConfig] = None,
    heat_multiplier: float = 1.0,
    grid_multiplier: float = 1.0,
) -> DirectImpactResult:
    """
    Calculate direct impacts separately for Electricity, Water, Transport, and Healthcare:
      - Heat-induced stress from ΔT and smooth high-heat exposure ramps
      - Scenario disruption inputs (grid capacity loss, water disruption, transport disruption)
    """
    cfg = sensitivity_cfg or settings.sector_sensitivity
    dt = heat_ctx.delta_temp_c

    # 1. Electricity: heat-driven cooling demand + grid capacity reduction shock
    raw_heat_power = (
        dt
        * cfg.power_temp_sensitivity
        * heat_multiplier
        * (cfg.power_baseline_load_factor + cfg.power_baseline_amp_factor * baseline_power)
    )
    dh_power = _apply_bounded_change(baseline_power, raw_heat_power)
    power_after_heat = clamp01(baseline_power + dh_power)

    grid_fraction = max(0.0, min(1.0, grid_capacity_reduction_pct / 100.0))
    ds_power = _apply_bounded_change(
        power_after_heat,
        grid_fraction * cfg.grid_reduction_sensitivity * grid_multiplier,
    )

    # 2. Water: direct heat demand + exogenous water disruption (power pumping handled in cascade)
    raw_heat_water = (
        dt
        * cfg.water_temp_sensitivity
        * heat_multiplier
        * (cfg.water_baseline_load_factor + cfg.water_baseline_amp_factor * baseline_water)
    )
    dh_water = _apply_bounded_change(baseline_water, raw_heat_water)
    water_after_heat = clamp01(baseline_water + dh_water)
    ds_water = _apply_bounded_change(water_after_heat, max(0.0, min(1.0, water_disruption_input)))

    # 3. Transportation: road/transit thermal exposure + exogenous transport disruption
    transport_ramp = cfg.transport_heat_ramp_gain * heat_multiplier * (
        _smooth_excess(heat_ctx.effective_temp_c, cfg.transport_heat_ramp_pivot_c)
        - _smooth_excess(heat_ctx.base_temp_c, cfg.transport_heat_ramp_pivot_c)
    )
    raw_heat_transport = (
        dt
        * cfg.transport_temp_sensitivity
        * heat_multiplier
        * (cfg.transport_baseline_load_factor + cfg.transport_baseline_amp_factor * baseline_transport)
        + transport_ramp
    )
    dh_transport = _apply_bounded_change(baseline_transport, raw_heat_transport)
    transport_after_heat = clamp01(baseline_transport + dh_transport)
    ds_transport = _apply_bounded_change(
        transport_after_heat, max(0.0, min(1.0, transport_disruption_input))
    )

    # 4. Healthcare: heat-illness demand & exposure (upstream failures enter via cascade)
    hospital_ramp = cfg.hospital_heat_ramp_gain * heat_multiplier * (
        _smooth_excess(heat_ctx.effective_temp_c, cfg.hospital_heat_ramp_pivot_c)
        - _smooth_excess(heat_ctx.base_temp_c, cfg.hospital_heat_ramp_pivot_c)
    )
    raw_heat_hospital = (
        dt
        * cfg.hospital_temp_sensitivity
        * heat_multiplier
        * (cfg.hospital_baseline_load_factor + cfg.hospital_baseline_amp_factor * baseline_hospital)
        + hospital_ramp
    )
    dh_hospital = _apply_bounded_change(baseline_hospital, raw_heat_hospital)
    ds_hospital = 0.0

    baseline = {
        "power_stress": baseline_power,
        "water_stress": baseline_water,
        "transport_stress": baseline_transport,
        "hospital_stress": baseline_hospital,
    }
    direct_heat_delta = {
        "power_stress": dh_power,
        "water_stress": dh_water,
        "transport_stress": dh_transport,
        "hospital_stress": dh_hospital,
    }
    disruption_shock_delta = {
        "power_stress": ds_power,
        "water_stress": ds_water,
        "transport_stress": ds_transport,
        "hospital_stress": ds_hospital,
    }
    direct_delta = {
        k: direct_heat_delta[k] + disruption_shock_delta[k] for k in baseline
    }
    direct_stress = {
        k: clamp01(baseline[k] + direct_delta[k]) for k in baseline
    }

    driver_notes = {
        "power_stress": (
            f"Cooling/AC demand (ΔT={dt:+.2f}°C, mult={heat_multiplier:.2f}x -> {dh_power:+.4f}) "
            f"+ grid reduction ({grid_capacity_reduction_pct:g}% -> {ds_power:+.4f})."
        ),
        "water_stress": (
            f"Direct heat demand ({dh_water:+.4f}) + water disruption input "
            f"({water_disruption_input:.2f} -> {ds_water:+.4f}); pumping dependency handled in cascade."
        ),
        "transport_stress": (
            f"Thermal exposure & ramp >{cfg.transport_heat_ramp_pivot_c}°C ({dh_transport:+.4f}) "
            f"+ transport disruption input ({transport_disruption_input:.2f} -> {ds_transport:+.4f})."
        ),
        "hospital_stress": (
            f"Direct heat-illness demand & ramp >{cfg.hospital_heat_ramp_pivot_c}°C ({dh_hospital:+.4f}); "
            f"incoming power/water/transport strain modeled in cascade."
        ),
    }

    return DirectImpactResult(
        baseline_stress=baseline,
        direct_heat_delta=direct_heat_delta,
        disruption_shock_delta=disruption_shock_delta,
        direct_delta=direct_delta,
        direct_stress=direct_stress,
        driver_notes=driver_notes,
    )
