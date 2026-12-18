import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, ListChecks, Map as MapIcon, SlidersHorizontal } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { HyderabadMap3D } from "../components/maps/HyderabadMap3D";
import {
  ErrorStateBanner,
  LoadingPanel,
  RiskBadge,
  TransparencyNotice,
} from "../components/shared/StatusPrimitives";
import { useHeatAfter } from "../hooks/useHeatAfterContext";
import { fmtScore } from "../utils/format";

export const OverviewPage: React.FC = () => {
  const {
    loading,
    error,
    refreshCoreData,
    zones,
    baselineRankings,
    baselineGeoJSON,
    activeSimulation,
    sessionHistory,
  } = useHeatAfter();

  const metrics = useMemo(() => {
    const activeRanks = activeSimulation
      ? activeSimulation.results.map((r) => r.risk)
      : baselineRankings?.rankings || [];

    const avgRisk =
      activeRanks.length > 0
        ? activeRanks.reduce((sum, r) => sum + r.risk_score, 0) / activeRanks.length
        : null;
    const highest = activeRanks[0] || null;
    const elevatedCount = activeRanks.filter((r) => r.high_risk_flag).length;

    return { activeRanks, avgRisk, highest, elevatedCount };
  }, [activeSimulation, baselineRankings]);

  const latestSim = activeSimulation || sessionHistory[0]?.response || null;

  return (
    <AppShell
      title="Command Centre"
      subtitle="Hyderabad Urban Heat & Infrastructure Cascade Overview"
      actions={
        <Link
          to="/map"
          className="inline-flex items-center gap-2 rounded bg-[#D95D24] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#C24E1B]"
        >
          Explore Hyderabad
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {error && <ErrorStateBanner message={error} onRetry={() => void refreshCoreData()} />}

      {loading && !zones.length ? (
        <LoadingPanel />
      ) : (
        <div className="space-y-6">
          {/* Editorial Hero Strip */}
          <section className="rounded border border-[#252C38] bg-[#0E1116] p-6 text-[#F4F1EA] sm:p-8">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <p className="font-mono-num text-[11px] uppercase tracking-[0.2em] text-[#D95D24]">
                  HEATAFTER · HYDERABAD PILOT · PROBLEM STATEMENT 8.3
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                  Predicting the Chain Reaction of Extreme Heat.
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#CBD5E1]">
                  Explore how extreme heat can propagate through urban infrastructure and change the
                  vulnerability of different areas. Don&apos;t just see where the heat is—understand
                  what the heat can cause next.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <Link
                  to="/map"
                  className="inline-flex items-center gap-2 rounded bg-[#D95D24] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#C24E1B]"
                >
                  <MapIcon className="h-4 w-4" />
                  Explore Hyderabad
                </Link>
                <Link
                  to="/simulate"
                  className="inline-flex items-center gap-2 rounded border border-[#334155] bg-[#151A22] px-4 py-2.5 text-sm font-medium text-[#F4F1EA] transition hover:border-[#D95D24]"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Run Scenario
                </Link>
              </div>
            </div>

            {/* Restrained KPI Strip */}
            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#252C38] pt-5 sm:grid-cols-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#94A0B3]">
                  Demonstration Zones
                </p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-white">
                  {zones.length || "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#94A0B3]">
                  Highest-Risk Zone
                </p>
                <p className="mt-1 truncate font-display text-lg font-semibold text-[#FDBA74]">
                  {metrics.highest ? metrics.highest.zone : "—"}
                </p>
                <p className="font-mono-num text-xs text-[#94A0B3]">
                  {metrics.highest ? `Score ${fmtScore(metrics.highest.risk_score, 3)}` : ""}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#94A0B3]">
                  Average Composite Risk
                </p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-white">
                  {fmtScore(metrics.avgRisk, 3)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#94A0B3]">
                  Elevated Risk Zones (≥0.60)
                </p>
                <p className="mt-1 font-mono-num text-2xl font-semibold text-[#D95D24]">
                  {metrics.elevatedCount}
                  <span className="ml-1.5 text-xs font-normal text-[#94A0B3]">
                    / {metrics.activeRanks.length || 14}
                  </span>
                </p>
              </div>
            </div>
          </section>

          {/* Main Map Preview + Highest-Risk Ranked List */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#141923]">
                  Hyderabad Locality Vulnerability Preview
                </h3>
                <Link
                  to="/map"
                  className="text-xs font-medium text-[#D95D24] hover:underline"
                >
                  Open full 3D map →
                </Link>
              </div>
              <HyderabadMap3D
                geojson={baselineGeoJSON}
                layerMode="overall_risk"
                heightClass="h-[420px]"
              />
            </div>

            <div className="flex flex-col justify-between gap-4 lg:col-span-5">
              {/* Top ranked list */}
              <div className="rounded border border-[#DED9CE] bg-white p-5">
                <div className="flex items-center justify-between border-b border-[#ECE8DF] pb-3">
                  <div>
                    <h3 className="font-display text-base font-semibold">
                      Highest-Risk Zones
                    </h3>
                    <p className="text-xs text-[#525F70]">
                      {activeSimulation
                        ? `Scenario: ${activeSimulation.input_scenario.scenario_name}`
                        : "Baseline synthetic/hybrid demonstration ranking"}
                    </p>
                  </div>
                  <Link to="/risk" className="text-xs font-medium text-[#D95D24] hover:underline">
                    All 14 →
                  </Link>
                </div>

                <div className="mt-3 divide-y divide-[#ECE8DF]">
                  {metrics.activeRanks.slice(0, 6).map((z) => (
                    <div key={z.zone_slug} className="flex items-center justify-between py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 font-mono-num text-xs text-[#525F70]">
                          #{z.scenario_rank}
                        </span>
                        <span className="truncate text-sm font-medium text-[#141923]">
                          {z.zone}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono-num text-xs font-semibold text-[#141923]">
                          {z.risk_score.toFixed(3)}
                        </span>
                        <RiskBadge level={z.risk_level} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent/Current Simulation Status */}
              <div className="rounded border border-[#DED9CE] bg-white p-5">
                <h3 className="font-display text-sm font-semibold">
                  Current Simulation Context
                </h3>
                {latestSim ? (
                  <div className="mt-2 space-y-2 text-xs text-[#525F70]">
                    <p>
                      <span className="font-medium text-[#141923]">Scenario:</span>{" "}
                      <span className="font-mono-num">
                        {latestSim.input_scenario.scenario_name} ({latestSim.input_scenario.assumption_profile})
                      </span>
                    </p>
                    <p>
                      <span className="font-medium text-[#141923]">Grid Reduction:</span>{" "}
                      <span className="font-mono-num">
                        {latestSim.input_scenario.grid_capacity_reduction_pct}%
                      </span>{" "}
                      · Zones Evaluated:{" "}
                      <span className="font-mono-num">{latestSim.zone_count}</span>
                    </p>
                    <Link
                      to="/simulate"
                      className="mt-1 inline-flex items-center gap-1.5 font-medium text-[#D95D24] hover:underline"
                    >
                      Adjust scenario parameters →
                    </Link>
                  </div>
                ) : (
                  <div className="mt-2 space-y-3">
                    <p className="text-xs leading-relaxed text-[#525F70]">
                      No conditional what-if simulation run in this browser session yet. Currently
                      displaying baseline demonstration inputs.
                    </p>
                    <Link
                      to="/simulate"
                      className="inline-flex items-center gap-2 rounded border border-[#141923] px-3 py-1.5 text-xs font-semibold text-[#141923] transition hover:bg-[#141923] hover:text-white"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Create What-If Scenario
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                to: "/map",
                title: "Explore Heat Map",
                desc: "Inspect 3D locality layers & click zones",
                icon: MapIcon,
              },
              {
                to: "/simulate",
                title: "Run Simulation",
                desc: "Test 43°C–47°C heat & grid capacity loss",
                icon: SlidersHorizontal,
              },
              {
                to: "/risk",
                title: "Compare Risk",
                desc: "Analyze direct risk vs cascade contributions",
                icon: BarChart3,
              },
              {
                to: "/recommendations",
                title: "View Recommendations",
                desc: "Sector preparedness priorities by zone",
                icon: ListChecks,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-start gap-3 rounded border border-[#DED9CE] bg-white p-4 transition hover:border-[#D95D24]"
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#D95D24]" />
                  <div>
                    <p className="font-display text-sm font-semibold text-[#141923] group-hover:text-[#D95D24]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#525F70]">{item.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          <TransparencyNotice />
        </div>
      )}
    </AppShell>
  );
};
