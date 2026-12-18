import React, { useMemo, useState } from "react";
import { ArrowUpDown, Search } from "lucide-react";
import {
  BaselineVsScenarioRankChart,
  GroupedSectorChart,
  HorizontalRankingChart,
} from "../components/charts/AnalyticsCharts";
import { AppShell } from "../components/layout/AppShell";
import {
  ErrorStateBanner,
  LoadingPanel,
  RankDeltaPill,
  RiskBadge,
  TransparencyNotice,
} from "../components/shared/StatusPrimitives";
import { ZoneInspectorPanel } from "../components/shared/ZoneInspectorPanel";
import { useHeatAfter } from "../hooks/useHeatAfterContext";
import type { RiskLevel } from "../types/api";

export const RiskAnalysisPage: React.FC = () => {
  const { loading, error, refreshCoreData, zones, baselineRankings, activeSimulation } =
    useHeatAfter();
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState<RiskLevel | "all">("all");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedZoneSlug, setSelectedZoneSlug] = useState<string | null>(null);

  const rankings = useMemo(() => {
    const baseList = activeSimulation
      ? activeSimulation.results.map((r) => r.risk)
      : baselineRankings?.rankings || [];

    const filtered = baseList.filter((r) => {
      const matchesName = r.zone.toLowerCase().includes(search.trim().toLowerCase());
      const matchesLevel = levelFilter === "all" || r.risk_level === levelFilter;
      return matchesName && matchesLevel;
    });

    return [...filtered].sort((a, b) =>
      sortAsc ? a.risk_score - b.risk_score : b.risk_score - a.risk_score
    );
  }, [activeSimulation, baselineRankings, search, levelFilter, sortAsc]);

  const sectorChartData = useMemo(() => {
    if (activeSimulation) {
      return activeSimulation.results.map((r) => ({
        zone: r.zone,
        zone_slug: r.zone_slug,
        power_stress: r.final_stress.power_stress,
        water_stress: r.final_stress.water_stress,
        transport_stress: r.final_stress.transport_stress,
        hospital_stress: r.final_stress.hospital_stress,
      }));
    }
    return zones.map((z) => ({
      zone: z.name,
      zone_slug: z.zone_slug,
      power_stress: z.power_stress,
      water_stress: z.water_stress,
      transport_stress: z.transport_stress,
      hospital_stress: z.hospital_stress,
    }));
  }, [activeSimulation, zones]);

  return (
    <AppShell
      title="Risk Analysis & Vulnerability Ranking"
      subtitle="Decomposed direct infrastructure risk, cascade contribution, and zone prioritization across all 14 Hyderabad localities"
    >
      {error && <ErrorStateBanner message={error} onRetry={() => void refreshCoreData()} />}

      {loading && !rankings.length ? (
        <LoadingPanel />
      ) : (
        <div className="space-y-6">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#DED9CE] bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#525F70]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search zone..."
                  aria-label="Search zone"
                  className="rounded border border-[#DED9CE] bg-[#F6F4EF] py-1.5 pl-8 pr-3 text-xs text-[#141923] focus:border-[#D95D24] focus:outline-none"
                />
              </div>

              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as RiskLevel | "all")}
                aria-label="Filter by risk level"
                className="rounded border border-[#DED9CE] bg-[#F6F4EF] px-2.5 py-1.5 text-xs text-[#141923]"
              >
                <option value="all">All Risk Levels</option>
                <option value="critical">Critical (≥ 0.70)</option>
                <option value="high">High (0.60–0.69)</option>
                <option value="moderate">Moderate (0.45–0.59)</option>
                <option value="low">Low (&lt; 0.45)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded border border-[#DED9CE] px-3 py-1.5 text-xs font-medium text-[#141923] hover:bg-[#ECE8DF]"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Sort: {sortAsc ? "Lowest Risk First" : "Highest Risk First"}
            </button>
          </div>

          {/* Main Ranking Table + Optional Inspector */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div
              className={`rounded border border-[#DED9CE] bg-white p-5 ${
                selectedZoneSlug ? "lg:col-span-8" : "lg:col-span-12"
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">
                  Zone Vulnerability Ranking ({rankings.length})
                </h2>
                <span className="text-xs text-[#525F70]">Click any row to open analytical profile</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DED9CE] text-[11px] uppercase tracking-wider text-[#525F70]">
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Zone</th>
                      <th className="py-2 pr-3">Risk Score</th>
                      <th className="py-2 pr-3">Direct</th>
                      <th className="py-2 pr-3">Cascade</th>
                      <th className="py-2 pr-3">Shift</th>
                      <th className="py-2 pr-3">Level</th>
                      <th className="py-2">Explanation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE8DF]">
                    {rankings.map((r) => (
                      <tr
                        key={r.zone_slug}
                        onClick={() => setSelectedZoneSlug(r.zone_slug)}
                        className={`cursor-pointer transition ${
                          selectedZoneSlug === r.zone_slug
                            ? "bg-[#D95D24]/10"
                            : "hover:bg-[#F6F4EF]"
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-mono-num font-semibold">
                          #{r.scenario_rank}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#141923]">{r.zone}</td>
                        <td className="py-2.5 pr-3 font-mono-num font-semibold">
                          {r.risk_score.toFixed(3)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num text-[#525F70]">
                          {r.risk_direct.toFixed(3)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num text-[#6D5CAE]">
                          +{r.cascade_contribution.toFixed(3)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <RankDeltaPill change={r.rank_change} />
                        </td>
                        <td className="py-2.5 pr-3">
                          <RiskBadge level={r.risk_level} />
                        </td>
                        <td className="max-w-xs truncate py-2.5 text-[#525F70]" title={r.why_ranked}>
                          {r.why_ranked}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedZoneSlug && (
              <div className="lg:col-span-4">
                <ZoneInspectorPanel
                  zoneSlug={selectedZoneSlug}
                  onClose={() => setSelectedZoneSlug(null)}
                />
              </div>
            )}
          </div>

          {/* Analytical Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded border border-[#DED9CE] bg-white p-5 lg:col-span-6">
              <h3 className="mb-3 font-display text-base font-semibold">
                Direct Risk vs. Cascade Contribution
              </h3>
              <HorizontalRankingChart
                rankings={rankings}
                onSelectZone={(slug) => setSelectedZoneSlug(slug)}
              />
            </div>

            <div className="rounded border border-[#DED9CE] bg-white p-5 lg:col-span-6">
              <h3 className="mb-3 font-display text-base font-semibold">
                Sector-Level Stress Comparison
              </h3>
              <GroupedSectorChart zones={sectorChartData} />
            </div>
          </div>

          {activeSimulation && (
            <div className="rounded border border-[#DED9CE] bg-white p-5">
              <h3 className="mb-3 font-display text-base font-semibold">
                Baseline vs. Simulated Ranking Shift
              </h3>
              <BaselineVsScenarioRankChart results={activeSimulation.results} />
            </div>
          )}

          <div className="rounded border border-[#DED9CE] bg-[#ECE8DF]/60 p-4 text-xs text-[#525F70]">
            <span className="font-semibold text-[#141923]">Missing Indicator Policy:</span>{" "}
            Population exposure and hospital bed capacity are marked{" "}
            <span className="font-mono-num">unobserved_not_treated_as_zero</span> in the backend
            and are never assumed to be zero vulnerability.
          </div>

          <TransparencyNotice compact />
        </div>
      )}
    </AppShell>
  );
};
