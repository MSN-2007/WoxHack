import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, Zap, Droplets, Bus, HeartPulse } from "lucide-react";
import { runScenarioSimulation } from "../api/simulations";
import { AppShell } from "../components/layout/AppShell";
import {
  ErrorStateBanner,
  LoadingPanel,
  TransparencyNotice,
} from "../components/shared/StatusPrimitives";
import { useHeatAfter } from "../hooks/useHeatAfterContext";
import type { SimulationResponse } from "../types/api";

export const CascadePage: React.FC = () => {
  const { zones, activeSimulation } = useHeatAfter();
  const [selectedSlug, setSelectedSlug] = useState<string>("dilsukhnagar");
  const [previewSim, setPreviewSim] = useState<SimulationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // If no simulation is active, fetch a non-persisted 45°C + 20% grid preview so users can inspect live DAG edges
  useEffect(() => {
    if (activeSimulation) {
      setPreviewSim(activeSimulation);
      if (!activeSimulation.results.some((r) => r.zone_slug === selectedSlug)) {
        setSelectedSlug(activeSimulation.results[0]?.zone_slug || "dilsukhnagar");
      }
      return;
    }

    let active = true;
    setLoading(true);
    setErr(null);
    runScenarioSimulation({
      scenario: "45C",
      grid_capacity_reduction_pct: 20,
      persist: false,
    })
      .then((res) => {
        if (active) setPreviewSim(res);
      })
      .catch((e) => {
        if (active) setErr(e instanceof Error ? e.message : "Failed to load cascade breakdown.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeSimulation, selectedSlug]);

  const currentZone =
    previewSim?.results.find((r) => r.zone_slug === selectedSlug) ||
    previewSim?.results[0] ||
    null;

  return (
    <AppShell
      title="Cascade Intelligence"
      subtitle="Topological dependency chain showing how extreme heat propagates across infrastructure sectors without circular feedback loops"
    >
      {err && <ErrorStateBanner message={err} />}

      {loading && !currentZone ? (
        <LoadingPanel label="Computing topological cascade edges…" />
      ) : (
        <div className="space-y-6">
          {/* Scenario & Zone Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-[#DED9CE] bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="cascade-zone-select" className="text-xs font-semibold uppercase tracking-wider text-[#525F70]">
                Inspect Zone:
              </label>
              <select
                id="cascade-zone-select"
                value={currentZone?.zone_slug || selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
                className="rounded border border-[#DED9CE] bg-[#F6F4EF] px-3 py-1.5 text-sm font-medium text-[#141923]"
              >
                {(previewSim?.results || zones.map((z) => ({ zone_slug: z.zone_slug, zone: z.name }))).map(
                  (z) => (
                    <option key={z.zone_slug} value={z.zone_slug}>
                      {z.zone}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="font-mono-num text-xs text-[#525F70]">
              {activeSimulation ? (
                <span className="text-[#D95D24]">
                  Active scenario: {activeSimulation.input_scenario.scenario_name} (Grid -
                  {activeSimulation.input_scenario.grid_capacity_reduction_pct}%)
                </span>
              ) : (
                <span>
                  Preview scenario: 45°C + 20% Grid Reduction (run your own on Simulations page)
                </span>
              )}
            </div>
          </div>

          {/* Interactive DAG Dependency Diagram */}
          {currentZone && (
            <>
              <section className="rounded border border-[#252C38] bg-[#0E1116] p-6 text-[#F4F1EA]">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#252C38] pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold">
                      Infrastructure Dependency DAG — {currentZone.zone}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#94A0B3]">
                      1-pass topological order prevents circular runaway loops
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-[#FDBA74]">
                    Effective Temp: {currentZone.effective_temp_c.toFixed(1)}°C (Δ
                    {currentZone.delta_temp_c >= 0
                      ? `+${currentZone.delta_temp_c.toFixed(1)}`
                      : currentZone.delta_temp_c.toFixed(1)}
                    °C)
                  </span>
                </div>

                {/* Flow Structure */}
                <div className="flex flex-col items-center gap-3">
                  {/* Tier 0: Extreme Heat */}
                  <div className="w-full max-w-md rounded border border-[#D95D24]/60 bg-[#D95D24]/15 px-4 py-3 text-center">
                    <p className="font-mono-num text-[11px] uppercase tracking-widest text-[#FDBA74]">
                      Scenario Heat Input
                    </p>
                    <p className="mt-0.5 font-display text-sm font-semibold">
                      EXTREME HEAT ({currentZone.effective_temp_c.toFixed(1)}°C)
                    </p>
                  </div>

                  <ArrowDown className="h-4 w-4 text-[#94A0B3]" />

                  {/* Tier 1: Electricity */}
                  <div className="w-full max-w-md rounded border border-[#2563EB]/60 bg-[#2563EB]/15 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-display text-sm font-semibold text-blue-300">
                        <Zap className="h-4 w-4" /> Electricity / Power
                      </span>
                      <span className="font-mono-num text-sm font-bold text-white">
                        {currentZone.final_stress.power_stress.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono-num text-[11px] text-[#CBD5E1]">
                      Base {currentZone.baseline_stress.power_stress.toFixed(2)} + Heat{" "}
                      {currentZone.direct_heat_stress.power_stress >= 0 ? "+" : ""}
                      {currentZone.direct_heat_stress.power_stress.toFixed(3)} + Grid Shock{" "}
                      +{currentZone.disruption_shock_delta.power_stress.toFixed(3)}
                    </p>
                  </div>

                  <div className="flex items-center gap-12 text-[#94A0B3]">
                    <ArrowDown className="h-4 w-4" />
                    <ArrowDown className="h-4 w-4" />
                  </div>

                  {/* Tier 2: Water & Transport */}
                  <div className="grid w-full max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded border border-[#0D9488]/60 bg-[#0D9488]/15 px-4 py-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-display text-sm font-semibold text-teal-300">
                          <Droplets className="h-4 w-4" /> Water Supply
                        </span>
                        <span className="font-mono-num text-sm font-bold text-white">
                          {currentZone.final_stress.water_stress.toFixed(3)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono-num text-[11px] text-[#CBD5E1]">
                        Base {currentZone.baseline_stress.water_stress.toFixed(2)} + Direct{" "}
                        {currentZone.direct_delta.water_stress >= 0 ? "+" : ""}
                        {currentZone.direct_delta.water_stress.toFixed(3)} + Power Cascade{" "}
                        +{currentZone.additional_cascade_stress.water_stress.toFixed(3)}
                      </p>
                    </div>

                    <div className="rounded border border-[#B45309]/60 bg-[#B45309]/15 px-4 py-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-display text-sm font-semibold text-amber-300">
                          <Bus className="h-4 w-4" /> Transportation
                        </span>
                        <span className="font-mono-num text-sm font-bold text-white">
                          {currentZone.final_stress.transport_stress.toFixed(3)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono-num text-[11px] text-[#CBD5E1]">
                        Base {currentZone.baseline_stress.transport_stress.toFixed(2)} + Direct{" "}
                        {currentZone.direct_delta.transport_stress >= 0 ? "+" : ""}
                        {currentZone.direct_delta.transport_stress.toFixed(3)} + Power Cascade{" "}
                        +{currentZone.additional_cascade_stress.transport_stress.toFixed(3)}
                      </p>
                    </div>
                  </div>

                  <ArrowDown className="h-4 w-4 text-[#94A0B3]" />

                  {/* Tier 3: Healthcare */}
                  <div className="w-full max-w-lg rounded border border-[#DC2626]/60 bg-[#DC2626]/15 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-display text-sm font-semibold text-red-300">
                        <HeartPulse className="h-4 w-4" /> Healthcare / Hospitals
                      </span>
                      <span className="font-mono-num text-sm font-bold text-white">
                        {currentZone.final_stress.hospital_stress.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono-num text-[11px] text-[#CBD5E1]">
                      Base {currentZone.baseline_stress.hospital_stress.toFixed(2)} + Direct Heat{" "}
                      {currentZone.direct_heat_stress.hospital_stress >= 0 ? "+" : ""}
                      {currentZone.direct_heat_stress.hospital_stress.toFixed(3)} + Combined Cascade{" "}
                      +{currentZone.additional_cascade_stress.hospital_stress.toFixed(3)}
                    </p>
                  </div>
                </div>

                {/* Narrative explanation */}
                <div className="mt-6 rounded border border-[#252C38] bg-[#151A22] px-4 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                  <span className="font-semibold text-white">Dependency Chain Summary: </span>
                  {currentZone.cascade.dependency_chain_explanation}
                </div>
              </section>

              {/* Edge-by-edge breakdown & sector cards */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded border border-[#DED9CE] bg-white p-5 lg:col-span-6">
                  <h3 className="font-display text-base font-semibold">
                    Incoming Dependency Edges ({currentZone.cascade.dependency_impacts.length})
                  </h3>
                  {currentZone.cascade.dependency_impacts.length === 0 ? (
                    <p className="mt-3 text-xs text-[#525F70]">
                      No additional dynamic cascade edges triggered at this temperature delta.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {currentZone.cascade.dependency_impacts.map((edge, idx) => (
                        <div
                          key={idx}
                          className="rounded border border-[#ECE8DF] bg-[#F6F4EF] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between font-mono-num">
                            <span className="inline-flex items-center gap-1.5 font-semibold uppercase text-[#141923]">
                              {edge.from_sector} <ArrowRight className="h-3 w-3" /> {edge.to_sector}
                            </span>
                            <span className="text-[#6D5CAE] font-semibold">
                              +{edge.added_stress.toFixed(4)} (coeff {edge.coefficient})
                            </span>
                          </div>
                          <p className="mt-1 text-[#525F70]">{edge.explanation}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sector Stress Accounting Table */}
                <div className="rounded border border-[#DED9CE] bg-white p-5 lg:col-span-6">
                  <h3 className="font-display text-base font-semibold">
                    Sector Stress Decomposition
                  </h3>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#DED9CE] text-[11px] uppercase text-[#525F70]">
                          <th className="py-2 pr-2">Sector</th>
                          <th className="py-2 pr-2">Base</th>
                          <th className="py-2 pr-2">Heat Δ</th>
                          <th className="py-2 pr-2">Shock Δ</th>
                          <th className="py-2 pr-2">Cascade Δ</th>
                          <th className="py-2 text-right">Final</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECE8DF] font-mono-num">
                        {[
                          { label: "Electricity", key: "power_stress" as const, color: "#2563EB" },
                          { label: "Water", key: "water_stress" as const, color: "#0D9488" },
                          { label: "Transport", key: "transport_stress" as const, color: "#B45309" },
                          { label: "Healthcare", key: "hospital_stress" as const, color: "#DC2626" },
                        ].map((s) => (
                          <tr key={s.key}>
                            <td className="py-2.5 pr-2 font-sans font-medium" style={{ color: s.color }}>
                              {s.label}
                            </td>
                            <td className="py-2.5 pr-2">
                              {currentZone.baseline_stress[s.key].toFixed(3)}
                            </td>
                            <td className="py-2.5 pr-2">
                              {currentZone.direct_heat_stress[s.key] >= 0 ? "+" : ""}
                              {currentZone.direct_heat_stress[s.key].toFixed(3)}
                            </td>
                            <td className="py-2.5 pr-2">
                              +{currentZone.disruption_shock_delta[s.key].toFixed(3)}
                            </td>
                            <td className="py-2.5 pr-2 text-[#6D5CAE]">
                              +{currentZone.additional_cascade_stress[s.key].toFixed(3)}
                            </td>
                            <td className="py-2.5 text-right font-semibold">
                              {currentZone.final_stress[s.key].toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          <TransparencyNotice compact />
        </div>
      )}
    </AppShell>
  );
};
