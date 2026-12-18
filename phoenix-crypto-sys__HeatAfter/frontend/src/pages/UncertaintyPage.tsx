import React, { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { runUncertaintySimulation } from "../api/uncertainty";
import { UncertaintyRangeChart } from "../components/charts/AnalyticsCharts";
import { AppShell } from "../components/layout/AppShell";
import {
  ErrorStateBanner,
  LoadingPanel,
  TransparencyNotice,
} from "../components/shared/StatusPrimitives";
import type { UncertaintyResponse } from "../types/api";

export const UncertaintyPage: React.FC = () => {
  const [targetTempC, setTargetTempC] = useState<number>(45);
  const [gridReductionPct, setGridReductionPct] = useState<number>(20);
  const [waterDisruption, setWaterDisruption] = useState<number>(0);
  const [transportDisruption, setTransportDisruption] = useState<number>(0);
  const [data, setData] = useState<UncertaintyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const executeAnalysis = async (
    t = targetTempC,
    g = gridReductionPct,
    w = waterDisruption,
    tr = transportDisruption
  ) => {
    setLoading(true);
    setErr(null);
    try {
      const res = await runUncertaintySimulation({
        target_temp_c: t,
        grid_capacity_reduction_pct: g,
        water_disruption_input: w,
        transport_disruption_input: tr,
      });
      setData(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to run uncertainty analysis.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void executeAnalysis(45, 20, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppShell
      title="Uncertainty & Assumption Sensitivity"
      subtitle="Compare LOW, CENTRAL, and HIGH parameter assumptions across the exact same scenario"
    >
      <div className="space-y-6">
        {/* Explanatory banner */}
        <div className="rounded border border-[#6D5CAE]/30 bg-[#6D5CAE]/10 px-4 py-3 text-xs leading-relaxed text-[#3B2F6E]">
          <span className="font-semibold">Scenario Uncertainty Bands:</span> These results
          represent scenario uncertainty and assumption sensitivity. They are{" "}
          <strong>not</strong> statistically calibrated confidence intervals or probabilities.
        </div>

        {/* Scenario selector controls */}
        <div className="flex flex-wrap items-end gap-4 rounded border border-[#DED9CE] bg-white p-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#525F70]">
              Scenario Temp
            </label>
            <div className="mt-1 flex gap-1.5">
              {[43, 45, 47].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTargetTempC(t)}
                  className={`rounded border px-2.5 py-1 font-mono-num text-xs ${
                    targetTempC === t
                      ? "border-[#D95D24] bg-[#D95D24] text-white"
                      : "border-[#DED9CE] text-[#141923]"
                  }`}
                >
                  {t}°C
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#525F70]">
              Grid Reduction ({gridReductionPct}%)
            </label>
            <input
              type="range"
              min={0}
              max={50}
              step={5}
              value={gridReductionPct}
              onChange={(e) => setGridReductionPct(Number(e.target.value))}
              aria-label="Uncertainty grid reduction percentage"
              className="mt-2 w-36 accent-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#525F70]">
              Water Shock ({waterDisruption.toFixed(2)})
            </label>
            <input
              type="range"
              min={0}
              max={0.6}
              step={0.1}
              value={waterDisruption}
              onChange={(e) => setWaterDisruption(Number(e.target.value))}
              aria-label="Uncertainty water shock"
              className="mt-2 w-32 accent-[#0D9488]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#525F70]">
              Transport Shock ({transportDisruption.toFixed(2)})
            </label>
            <input
              type="range"
              min={0}
              max={0.6}
              step={0.1}
              value={transportDisruption}
              onChange={(e) => setTransportDisruption(Number(e.target.value))}
              aria-label="Uncertainty transport shock"
              className="mt-2 w-32 accent-[#B45309]"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void executeAnalysis()}
            className="ml-auto inline-flex items-center gap-2 rounded bg-[#6D5CAE] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5B4B99] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {loading ? "Evaluating Profiles…" : "Compare Profiles"}
          </button>
        </div>

        {err && <ErrorStateBanner message={err} onRetry={() => void executeAnalysis()} />}

        {loading && !data ? (
          <LoadingPanel label="Running LOW, CENTRAL, and HIGH profiles…" />
        ) : (
          data && (
            <>
              {/* Three-profile summary */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {(["LOW", "CENTRAL", "HIGH"] as const).map((prof) => {
                  const p = data.profiles_summary[prof];
                  return (
                    <div key={prof} className="rounded border border-[#DED9CE] bg-white p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#6D5CAE]">
                          {prof} PROFILE
                        </span>
                        <span className="font-mono-num text-[11px] text-[#525F70]">
                          Heat {p.heat_sensitivity_multiplier}x · Cascade {p.cascade_multiplier}x
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#525F70]">{p.description}</p>
                    </div>
                  );
                })}
              </div>

              {/* Persistent high-risk & rank-volatile zones */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded border border-[#DED9CE] bg-white p-5">
                  <h3 className="font-display text-sm font-semibold">
                    Persistent High-Risk Zones Across All Profiles (
                    {data.persistent_high_risk_zones.length})
                  </h3>
                  <p className="mt-1 text-xs text-[#525F70]">
                    Zones remaining ≥ 0.60 risk under LOW, CENTRAL, and HIGH assumptions
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {data.persistent_high_risk_zones.length > 0 ? (
                      data.persistent_high_risk_zones.map((name) => (
                        <span
                          key={name}
                          className="rounded border border-[#B91C1C]/30 bg-[#B91C1C]/10 px-2.5 py-1 text-xs font-medium text-[#B91C1C]"
                        >
                          {name}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#525F70]">None under all three profiles</span>
                    )}
                  </div>
                </div>

                <div className="rounded border border-[#DED9CE] bg-white p-5">
                  <h3 className="font-display text-sm font-semibold">
                    Rank-Volatile Zones ({data.rank_volatile_zones.length})
                  </h3>
                  <p className="mt-1 text-xs text-[#525F70]">
                    Zones shifting by ≥ 2 rank positions across assumption profiles
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {data.rank_volatile_zones.length > 0 ? (
                      data.rank_volatile_zones.map((name) => (
                        <span
                          key={name}
                          className="rounded border border-[#6D5CAE]/30 bg-[#6D5CAE]/10 px-2.5 py-1 text-xs font-medium text-[#6D5CAE]"
                        >
                          {name}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#525F70]">
                        Relative rankings remain stable (spread &lt; 2) across profiles
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Risk range plot */}
              <div className="rounded border border-[#DED9CE] bg-white p-5">
                <h3 className="mb-4 font-display text-base font-semibold">
                  LOW / CENTRAL / HIGH Scenario Risk Bands
                </h3>
                <UncertaintyRangeChart items={data.zone_uncertainty} />
              </div>

              {/* Detailed sensitivity table */}
              <div className="rounded border border-[#DED9CE] bg-white p-5">
                <h3 className="mb-3 font-display text-base font-semibold">
                  Profile Comparison Matrix
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DED9CE] text-[11px] uppercase text-[#525F70]">
                        <th className="py-2 pr-3">Zone</th>
                        <th className="py-2 pr-3">LOW Score / Rank</th>
                        <th className="py-2 pr-3">CENTRAL Score / Rank</th>
                        <th className="py-2 pr-3">HIGH Score / Rank</th>
                        <th className="py-2 pr-3">Risk Range</th>
                        <th className="py-2">Rank Spread</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE8DF] font-mono-num">
                      {data.zone_uncertainty.map((z) => (
                        <tr key={z.zone_slug} className="hover:bg-[#F6F4EF]">
                          <td className="py-2.5 pr-3 font-sans font-medium text-[#141923]">
                            {z.zone}
                          </td>
                          <td className="py-2.5 pr-3 text-[#0D9488]">
                            {z.risk_scores.LOW.toFixed(3)} (#{z.rankings.LOW})
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#6D5CAE]">
                            {z.risk_scores.CENTRAL.toFixed(3)} (#{z.rankings.CENTRAL})
                          </td>
                          <td className="py-2.5 pr-3 text-[#B91C1C]">
                            {z.risk_scores.HIGH.toFixed(3)} (#{z.rankings.HIGH})
                          </td>
                          <td className="py-2.5 pr-3">{z.risk_range.toFixed(3)}</td>
                          <td className="py-2.5">{z.rank_spread}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )
        )}

        <TransparencyNotice compact />
      </div>
    </AppShell>
  );
};
