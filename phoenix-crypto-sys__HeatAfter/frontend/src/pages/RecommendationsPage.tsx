import React, { useEffect, useMemo, useState } from "react";
import { fetchRecommendations } from "../api/recommendations";
import { AppShell } from "../components/layout/AppShell";
import {
  ErrorStateBanner,
  LoadingPanel,
  RiskBadge,
  TransparencyNotice,
} from "../components/shared/StatusPrimitives";
import { useHeatAfter } from "../hooks/useHeatAfterContext";
import type { RiskLevel, ZoneRecommendation } from "../types/api";
import { SECTOR_META } from "../utils/format";

type SectorFilter = "all" | "power" | "water" | "transport" | "hospital";

export const RecommendationsPage: React.FC = () => {
  const { zones, activeSimulation } = useHeatAfter();
  const [recs, setRecs] = useState<ZoneRecommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState("all");
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<RiskLevel | "all">("all");

  useEffect(() => {
    if (activeSimulation) {
      setRecs(activeSimulation.recommendations);
      return;
    }

    let active = true;
    setLoading(true);
    setErr(null);
    fetchRecommendations()
      .then((res) => {
        if (active) setRecs(res.recommendations);
      })
      .catch((e) => {
        if (active) setErr(e instanceof Error ? e.message : "Failed to load recommendations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeSimulation]);

  const filtered = useMemo(() => {
    return recs.filter((r) => {
      const okZone = zoneFilter === "all" || r.zone_slug === zoneFilter;
      const okPriority = priorityFilter === "all" || r.priority === priorityFilter;
      const okSector =
        sectorFilter === "all" ||
        r.sector_actions.some((sa) => sa.sector === sectorFilter);
      return okZone && okPriority && okSector;
    });
  }, [recs, zoneFilter, priorityFilter, sectorFilter]);

  const groupedBySector = useMemo(() => {
    const groups: Record<
      "power" | "water" | "transport" | "hospital",
      { zone: string; priority: RiskLevel; stress: number; actions: string[]; explanation: string }[]
    > = {
      power: [],
      water: [],
      transport: [],
      hospital: [],
    };

    for (const r of filtered) {
      for (const sa of r.sector_actions) {
        const key = sa.sector as "power" | "water" | "transport" | "hospital";
        if (sectorFilter !== "all" && key !== sectorFilter) continue;
        if (groups[key]) {
          groups[key].push({
            zone: r.zone,
            priority: r.priority,
            stress: sa.stress_score,
            actions: sa.actions,
            explanation: r.explanation,
          });
        }
      }
    }
    return groups;
  }, [filtered, sectorFilter]);

  return (
    <AppShell
      title="Preparedness Recommendations"
      subtitle="Model-generated operational guidance tied directly to simulated infrastructure stress scores"
    >
      <div className="space-y-6">
        <div className="rounded border border-[#DED9CE] bg-[#ECE8DF] px-4 py-3 text-xs text-[#525F70]">
          <span className="font-semibold text-[#141923]">Guidance Disclaimer:</span> These
          recommendations are model-generated preparedness suggestions for planning exploration.
          They are not official government directives and do not guarantee outage prevention.
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded border border-[#DED9CE] bg-white p-4">
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value as SectorFilter)}
            aria-label="Filter by sector"
            className="rounded border border-[#DED9CE] bg-[#F6F4EF] px-3 py-1.5 text-xs font-medium text-[#141923]"
          >
            <option value="all">All Sectors</option>
            <option value="power">Electricity</option>
            <option value="water">Water</option>
            <option value="transport">Transportation</option>
            <option value="hospital">Healthcare</option>
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            aria-label="Filter by zone"
            className="rounded border border-[#DED9CE] bg-[#F6F4EF] px-3 py-1.5 text-xs font-medium text-[#141923]"
          >
            <option value="all">All 14 Zones</option>
            {zones.map((z) => (
              <option key={z.zone_slug} value={z.zone_slug}>
                {z.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as RiskLevel | "all")}
            aria-label="Filter by priority"
            className="rounded border border-[#DED9CE] bg-[#F6F4EF] px-3 py-1.5 text-xs font-medium text-[#141923]"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="moderate">Moderate</option>
            <option value="low">Low</option>
          </select>

          <span className="ml-auto font-mono-num text-xs text-[#525F70]">
            {filtered.length} zone(s) matched
          </span>
        </div>

        {err && <ErrorStateBanner message={err} />}

        {loading && !recs.length ? (
          <LoadingPanel />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {(["power", "water", "transport", "hospital"] as const).map((secKey) => {
              if (sectorFilter !== "all" && sectorFilter !== secKey) return null;
              const meta = SECTOR_META[secKey];
              const entries = groupedBySector[secKey];

              return (
                <section
                  key={secKey}
                  className="rounded border border-[#DED9CE] bg-white p-5"
                >
                  <div className="flex items-center justify-between border-b border-[#ECE8DF] pb-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-sm"
                        style={{ backgroundColor: meta.color }}
                      />
                      <h2 className="font-display text-base font-semibold">{meta.label}</h2>
                    </div>
                    <span className="font-mono-num text-xs text-[#525F70]">
                      {entries.length} zone(s)
                    </span>
                  </div>

                  {entries.length === 0 ? (
                    <p className="mt-4 text-xs text-[#525F70]">
                      No zones matched for this sector under the active filters.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {entries.map((entry, idx) => (
                        <div
                          key={`${entry.zone}-${idx}`}
                          className="rounded border border-[#ECE8DF] bg-[#F6F4EF]/70 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#141923]">
                              {entry.zone}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-xs text-[#525F70]">
                                stress {entry.stress.toFixed(2)}
                              </span>
                              <RiskBadge level={entry.priority} />
                            </div>
                          </div>
                          <p className="mt-1.5 text-xs text-[#525F70]">{entry.explanation}</p>
                          <ul className="mt-2 space-y-1 text-xs text-[#141923]">
                            {entry.actions.map((a, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span
                                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: meta.color }}
                                />
                                <span>{a}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        <TransparencyNotice compact />
      </div>
    </AppShell>
  );
};
