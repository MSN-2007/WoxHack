import React, { useMemo, useState } from "react";
import { Download, History, Play, RotateCcw } from "lucide-react";
import { runScenarioSimulation } from "../api/simulations";
import { BaselineVsScenarioRankChart } from "../components/charts/AnalyticsCharts";
import { AppShell } from "../components/layout/AppShell";
import {
  ErrorStateBanner,
  RankDeltaPill,
  RiskBadge,
  TransparencyNotice,
} from "../components/shared/StatusPrimitives";
import { useHeatAfter } from "../hooks/useHeatAfterContext";
import type { AssumptionProfile, SimulationRequest } from "../types/api";
import { fmtSigned } from "../utils/format";

type TempMode = "baseline" | "preset_or_target" | "delta";

export const SimulationsPage: React.FC = () => {
  const {
    zones,
    activeSimulation,
    recordSimulation,
    setActiveSimulation,
    clearActiveSimulation,
    sessionHistory,
  } = useHeatAfter();

  const [tempMode, setTempMode] = useState<TempMode>("preset_or_target");
  const [targetTempC, setTargetTempC] = useState<number>(45.0);
  const [deltaTempC, setDeltaTempC] = useState<number>(2.0);
  const [gridReductionPct, setGridReductionPct] = useState<number>(20);
  const [waterDisruption, setWaterDisruption] = useState<number>(0.0);
  const [transportDisruption, setTransportDisruption] = useState<number>(0.0);
  const [selectedZoneSlugs, setSelectedZoneSlugs] = useState<string[]>([]);
  const [profile, setProfile] = useState<AssumptionProfile>("CENTRAL");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const baselineBySlug = useMemo(() => {
    const map = new Map<string, (typeof zones)[number]>();
    zones.forEach((z) => map.set(z.zone_slug, z));
    return map;
  }, [zones]);

  const toggleZoneSelection = (slug: string) => {
    setSelectedZoneSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;

    setRunning(true);
    setError(null);
    setConfirmation(null);

    const payload: SimulationRequest = {
      grid_capacity_reduction_pct: gridReductionPct,
      water_disruption_input: waterDisruption,
      transport_disruption_input: transportDisruption,
      assumption_profile: profile,
      persist: true,
    };

    if (tempMode === "baseline") {
      payload.scenario = "baseline";
    } else if (tempMode === "preset_or_target") {
      payload.target_temp_c = targetTempC;
    } else {
      payload.delta_temp_c = deltaTempC;
    }

    if (selectedZoneSlugs.length > 0) {
      payload.zone_ids = selectedZoneSlugs;
    }

    try {
      const res = await runScenarioSimulation(payload);
      recordSimulation(res);
      setConfirmation(
        `Scenario "${res.input_scenario.scenario_name}" (${res.input_scenario.assumption_profile}) completed across ${res.zone_count} zone(s)${res.run_id ? ` · saved as backend run #${res.run_id}` : ""}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setRunning(false);
    }
  };

  const exportJSON = () => {
    if (!activeSimulation) return;
    const blob = new Blob([JSON.stringify(activeSimulation, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `heatafter-simulation-${activeSimulation.run_id ?? "session"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    if (!activeSimulation) return;
    const header = [
      "scenario_rank",
      "baseline_rank",
      "rank_change",
      "zone",
      "effective_temp_c",
      "power_stress",
      "water_stress",
      "transport_stress",
      "hospital_stress",
      "cascade_strength",
      "risk_direct",
      "cascade_contribution",
      "risk_score",
      "risk_level",
    ].join(",");
    const rows = activeSimulation.results.map((r) =>
      [
        r.risk.scenario_rank,
        r.baseline_rank,
        r.risk.rank_change,
        `"${r.zone.replace(/"/g, '""')}"`,
        r.effective_temp_c,
        r.final_stress.power_stress,
        r.final_stress.water_stress,
        r.final_stress.transport_stress,
        r.final_stress.hospital_stress,
        r.cascade.effective_cascade_strength,
        r.risk.risk_direct,
        r.risk.cascade_contribution,
        r.risk.risk_score,
        r.risk.risk_level,
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `heatafter-simulation-${activeSimulation.run_id ?? "session"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const largestMovers = useMemo(() => {
    if (!activeSimulation) return [];
    return [...activeSimulation.results]
      .sort((a, b) => Math.abs(b.risk.rank_change) - Math.abs(a.risk.rank_change))
      .filter((r) => r.risk.rank_change !== 0)
      .slice(0, 4);
  }, [activeSimulation]);

  return (
    <AppShell
      title="What-If Scenario Engine"
      subtitle="Configure hypothetical heat, grid capacity, and sector disruption scenarios (conditional simulations, not weather forecasts)"
      actions={
        activeSimulation && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCSV}
              className="inline-flex items-center gap-1.5 rounded border border-[#DED9CE] bg-white px-3 py-1.5 text-xs font-medium text-[#141923] hover:bg-[#ECE8DF]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={exportJSON}
              className="inline-flex items-center gap-1.5 rounded border border-[#DED9CE] bg-white px-3 py-1.5 text-xs font-medium text-[#141923] hover:bg-[#ECE8DF]"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
          </div>
        )
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Scenario Builder Controls */}
        <form
          onSubmit={handleRunSimulation}
          className="space-y-5 rounded border border-[#DED9CE] bg-white p-5 lg:col-span-4 lg:self-start"
        >
          <div className="flex items-center justify-between border-b border-[#ECE8DF] pb-3">
            <h2 className="font-display text-base font-semibold">Scenario Parameters</h2>
            <button
              type="button"
              onClick={() => {
                setTempMode("baseline");
                setGridReductionPct(0);
                setWaterDisruption(0);
                setTransportDisruption(0);
                setSelectedZoneSlugs([]);
                setProfile("CENTRAL");
                clearActiveSimulation();
                setConfirmation(null);
              }}
              className="inline-flex items-center gap-1 text-xs text-[#525F70] hover:text-[#141923]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          {/* A. Temperature Scenario */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#525F70]">
              A. Temperature Scenario
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setTempMode("baseline")}
                className={`rounded border px-2 py-1.5 text-xs font-medium ${
                  tempMode === "baseline"
                    ? "border-[#141923] bg-[#141923] text-white"
                    : "border-[#DED9CE] text-[#141923] hover:bg-[#ECE8DF]"
                }`}
              >
                Baseline
              </button>
              {[43, 45, 47].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTempMode("preset_or_target");
                    setTargetTempC(t);
                  }}
                  className={`rounded border px-2 py-1.5 font-mono-num text-xs font-medium ${
                    tempMode === "preset_or_target" && targetTempC === t
                      ? "border-[#D95D24] bg-[#D95D24] text-white"
                      : "border-[#DED9CE] text-[#141923] hover:bg-[#ECE8DF]"
                  }`}
                >
                  {t}°C
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setTempMode("preset_or_target")}
                className={`rounded px-2 py-0.5 ${
                  tempMode === "preset_or_target"
                    ? "bg-[#ECE8DF] font-semibold text-[#141923]"
                    : "text-[#525F70]"
                }`}
              >
                Absolute °C
              </button>
              <button
                type="button"
                onClick={() => setTempMode("delta")}
                className={`rounded px-2 py-0.5 ${
                  tempMode === "delta"
                    ? "bg-[#ECE8DF] font-semibold text-[#141923]"
                    : "text-[#525F70]"
                }`}
              >
                Relative +ΔT
              </button>
            </div>

            {tempMode === "preset_or_target" && (
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#525F70]">Target Scenario Temp</span>
                  <span className="font-mono-num font-semibold text-[#D95D24]">
                    {targetTempC.toFixed(1)}°C
                  </span>
                </div>
                <input
                  type="range"
                  min={38}
                  max={50}
                  step={0.5}
                  value={targetTempC}
                  onChange={(e) => setTargetTempC(Number(e.target.value))}
                  aria-label="Target scenario temperature in Celsius"
                  className="mt-1 w-full accent-[#D95D24]"
                />
              </div>
            )}

            {tempMode === "delta" && (
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#525F70]">Relative Increase (ΔT)</span>
                  <span className="font-mono-num font-semibold text-[#D95D24]">
                    {deltaTempC >= 0 ? `+${deltaTempC.toFixed(1)}` : deltaTempC.toFixed(1)}°C
                  </span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={8}
                  step={0.5}
                  value={deltaTempC}
                  onChange={(e) => setDeltaTempC(Number(e.target.value))}
                  aria-label="Relative temperature change in Celsius"
                  className="mt-1 w-full accent-[#D95D24]"
                />
              </div>
            )}
          </div>

          {/* B. Electricity Grid Capacity Reduction */}
          <div className="space-y-2 border-t border-[#ECE8DF] pt-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#525F70]">
                B. Grid Capacity Reduction
              </label>
              <span className="font-mono-num text-xs font-semibold text-[#2563EB]">
                {gridReductionPct}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[0, 10, 20, 30].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setGridReductionPct(pct)}
                  className={`rounded border px-2 py-1 font-mono-num text-xs ${
                    gridReductionPct === pct
                      ? "border-[#2563EB] bg-[#2563EB] text-white"
                      : "border-[#DED9CE] text-[#141923] hover:bg-[#ECE8DF]"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={5}
              value={gridReductionPct}
              onChange={(e) => setGridReductionPct(Number(e.target.value))}
              aria-label="Grid capacity reduction percentage"
              className="w-full accent-[#2563EB]"
            />
          </div>

          {/* C & D. Water and Transport Disruption */}
          <div className="space-y-3 border-t border-[#ECE8DF] pt-4">
            <div>
              <div className="flex justify-between text-xs">
                <label className="font-semibold uppercase tracking-wider text-[#525F70]">
                  C. Water Disruption Shock
                </label>
                <span className="font-mono-num font-semibold text-[#0D9488]">
                  {waterDisruption.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={waterDisruption}
                onChange={(e) => setWaterDisruption(Number(e.target.value))}
                aria-label="Water disruption shock"
                className="mt-1 w-full accent-[#0D9488]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label className="font-semibold uppercase tracking-wider text-[#525F70]">
                  D. Transport Disruption Shock
                </label>
                <span className="font-mono-num font-semibold text-[#B45309]">
                  {transportDisruption.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={transportDisruption}
                onChange={(e) => setTransportDisruption(Number(e.target.value))}
                aria-label="Transport disruption shock"
                className="mt-1 w-full accent-[#B45309]"
              />
            </div>
          </div>

          {/* E. Assumption Profile */}
          <div className="space-y-2 border-t border-[#ECE8DF] pt-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#525F70]">
              E. Assumption Profile
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(["LOW", "CENTRAL", "HIGH"] as AssumptionProfile[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProfile(p)}
                  className={`rounded border px-2 py-1.5 font-mono-num text-xs font-semibold ${
                    profile === p
                      ? "border-[#6D5CAE] bg-[#6D5CAE] text-white"
                      : "border-[#DED9CE] text-[#141923] hover:bg-[#ECE8DF]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#525F70]">
              Single-profile simulation via <span className="font-mono-num">POST /simulate</span>.
              Use the Uncertainty page to compare all three side-by-side.
            </p>
          </div>

          {/* Zone Selection */}
          <div className="space-y-2 border-t border-[#ECE8DF] pt-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#525F70]">
                Target Zones ({selectedZoneSlugs.length || "All 14"})
              </label>
              {selectedZoneSlugs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedZoneSlugs([])}
                  className="text-[11px] text-[#D95D24] hover:underline"
                >
                  Select All 14
                </button>
              )}
            </div>
            <div className="max-h-36 overflow-y-auto rounded border border-[#ECE8DF] bg-[#F6F4EF] p-2">
              <div className="grid grid-cols-1 gap-1">
                {zones.map((z) => {
                  const checked = selectedZoneSlugs.includes(z.zone_slug);
                  return (
                    <label
                      key={z.zone_slug}
                      className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 text-xs hover:bg-white"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleZoneSelection(z.zone_slug)}
                        className="accent-[#D95D24]"
                      />
                      <span className="truncate">{z.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={running}
            className="flex w-full items-center justify-center gap-2 rounded bg-[#D95D24] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#C24E1B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {running ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Running Simulation…
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                RUN SIMULATION
              </>
            )}
          </button>
        </form>

        {/* Right: Results & Baseline Comparison */}
        <div className="space-y-6 lg:col-span-8">
          {error && <ErrorStateBanner message={error} />}

          {confirmation && (
            <div className="rounded border border-[#15803D]/30 bg-[#15803D]/10 px-4 py-2.5 text-xs font-medium text-[#15803D]">
              {confirmation}
            </div>
          )}

          {!activeSimulation ? (
            <div className="rounded border border-[#DED9CE] bg-white p-8 text-center">
              <h3 className="font-display text-lg font-semibold">
                Configure and run a conditional heatwave scenario
              </h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-[#525F70]">
                Select a temperature target (43°C, 45°C, 47°C, or custom), grid capacity reduction,
                or water/transport shocks on the left to observe cascading stress and ranking shifts.
              </p>
            </div>
          ) : (
            <>
              {/* Largest Movers & Critical Sectors */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded border border-[#DED9CE] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#525F70]">
                    Critical Sectors Breaching ≥ 0.60
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeSimulation.critical_infrastructure_sectors.length > 0 ? (
                      activeSimulation.critical_infrastructure_sectors.map((s) => (
                        <span
                          key={s}
                          className="rounded border border-[#D95D24]/30 bg-[#D95D24]/10 px-2.5 py-1 font-mono-num text-xs font-medium capitalize text-[#9A3412]"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#525F70]">None above 0.60 threshold</span>
                    )}
                  </div>
                </div>

                <div className="rounded border border-[#DED9CE] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#525F70]">
                    Largest Rank Shifts vs Baseline
                  </p>
                  {largestMovers.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      {largestMovers.map((m) => (
                        <div key={m.zone_slug} className="flex items-center justify-between text-xs">
                          <span className="font-medium">{m.zone}</span>
                          <span className="flex items-center gap-2 font-mono-num">
                            #{m.baseline_rank} → #{m.risk.scenario_rank}
                            <RankDeltaPill change={m.risk.rank_change} />
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#525F70]">
                      Relative rank ordering unchanged under this scenario.
                    </p>
                  )}
                </div>
              </div>

              {/* Baseline vs Scenario Comparison Table */}
              <div className="rounded border border-[#DED9CE] bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold">
                      Baseline vs. Scenario Comparison
                    </h3>
                    <p className="text-xs text-[#525F70]">
                      Showing direct heat delta, cascade addition, final stress, and risk shift
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-[#525F70]">
                    {activeSimulation.zone_count} zone(s)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DED9CE] text-[11px] uppercase tracking-wider text-[#525F70]">
                        <th className="py-2 pr-3">Rank</th>
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">Temp</th>
                        <th className="py-2 pr-3">Risk (Δ vs Base)</th>
                        <th className="py-2 pr-3">Direct / Cascade</th>
                        <th className="py-2 pr-3">Elec / Water / Trans / Hosp</th>
                        <th className="py-2">Priority</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE8DF]">
                      {activeSimulation.results.map((r) => {
                        const baseZone = baselineBySlug.get(r.zone_slug);
                        const riskDelta = baseZone ? r.risk.risk_score - baseZone.risk_score : null;
                        return (
                          <tr key={r.zone_slug} className="hover:bg-[#F6F4EF]/60">
                            <td className="py-2.5 pr-3 font-mono-num">
                              <span className="font-semibold">#{r.risk.scenario_rank}</span>{" "}
                              <RankDeltaPill change={r.risk.rank_change} />
                            </td>
                            <td className="py-2.5 pr-3 font-medium text-[#141923]">{r.zone}</td>
                            <td className="py-2.5 pr-3 font-mono-num text-[#D95D24]">
                              {r.effective_temp_c.toFixed(1)}°C
                            </td>
                            <td className="py-2.5 pr-3 font-mono-num">
                              <span className="font-semibold">{r.risk.risk_score.toFixed(3)}</span>
                              {riskDelta !== null && (
                                <span
                                  className={`ml-1.5 text-[11px] ${
                                    riskDelta > 0 ? "text-[#B91C1C]" : "text-[#15803D]"
                                  }`}
                                >
                                  ({fmtSigned(riskDelta, 3)})
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 font-mono-num text-[#525F70]">
                              {r.risk.risk_direct.toFixed(3)} /{" "}
                              <span className="text-[#6D5CAE]">
                                +{r.risk.cascade_contribution.toFixed(3)}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-mono-num text-[11px]">
                              <span className="text-[#2563EB]">
                                {r.final_stress.power_stress.toFixed(2)}
                              </span>{" "}
                              /{" "}
                              <span className="text-[#0D9488]">
                                {r.final_stress.water_stress.toFixed(2)}
                              </span>{" "}
                              /{" "}
                              <span className="text-[#B45309]">
                                {r.final_stress.transport_stress.toFixed(2)}
                              </span>{" "}
                              /{" "}
                              <span className="text-[#DC2626]">
                                {r.final_stress.hospital_stress.toFixed(2)}
                              </span>
                            </td>
                            <td className="py-2.5">
                              <RiskBadge level={r.risk.risk_level} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Rank Shift Visual Chart */}
              {activeSimulation.results.length > 1 && (
                <div className="rounded border border-[#DED9CE] bg-white p-5">
                  <h3 className="mb-3 font-display text-base font-semibold">
                    Baseline vs. Scenario Ranking Comparison
                  </h3>
                  <BaselineVsScenarioRankChart results={activeSimulation.results} />
                </div>
              )}
            </>
          )}

          {/* Session Simulation History */}
          {sessionHistory.length > 0 && (
            <div className="rounded border border-[#DED9CE] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                  <History className="h-4 w-4 text-[#525F70]" />
                  Session Scenario History
                </h3>
                <span className="text-[11px] text-[#525F70]">
                  Stored locally in browser session (backend run IDs persisted in SQLite)
                </span>
              </div>
              <div className="space-y-1.5">
                {sessionHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSimulation(item.response)}
                    className="flex w-full items-center justify-between rounded border border-[#ECE8DF] px-3 py-2 text-left text-xs transition hover:border-[#D95D24]"
                  >
                    <span className="font-medium text-[#141923]">
                      {item.response.input_scenario.scenario_name} ·{" "}
                      {item.response.input_scenario.assumption_profile} · Grid -
                      {item.response.input_scenario.grid_capacity_reduction_pct}%
                    </span>
                    <span className="font-mono-num text-[11px] text-[#525F70]">
                      {item.run_id ? `Run #${item.run_id}` : "Unpersisted"} ·{" "}
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <TransparencyNotice compact />
        </div>
      </div>
    </AppShell>
  );
};
