import React, { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";
import { fetchRecommendations } from "../../api/recommendations";
import { fetchZoneDetail } from "../../api/zones";
import { useHeatAfter } from "../../hooks/useHeatAfterContext";
import type { SimulatedZone, ZoneOut, ZoneRecommendation } from "../../types/api";
import { fmtScore, fmtTemp, SECTOR_META } from "../../utils/format";
import { RankDeltaPill, RiskBadge } from "./StatusPrimitives";

interface ZoneInspectorPanelProps {
  zoneSlug: string;
  onClose: () => void;
  dark?: boolean;
}

export const ZoneInspectorPanel: React.FC<ZoneInspectorPanelProps> = ({
  zoneSlug,
  onClose,
  dark = false,
}) => {
  const { activeSimulation, baselineRankings } = useHeatAfter();
  const [zoneDetail, setZoneDetail] = useState<ZoneOut | null>(null);
  const [recs, setRecs] = useState<ZoneRecommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const simMatch: SimulatedZone | undefined = activeSimulation?.results.find(
    (r) => r.zone_slug === zoneSlug
  );
  const baselineMatch = baselineRankings?.rankings.find((r) => r.zone_slug === zoneSlug);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErr(null);

    const scenarioQuery = activeSimulation
      ? {
          target_temp_c: activeSimulation.input_scenario.target_temp_c ?? undefined,
          delta_temp_c: activeSimulation.input_scenario.delta_temp_c ?? undefined,
          grid_capacity_reduction_pct:
            activeSimulation.input_scenario.grid_capacity_reduction_pct,
          assumption_profile: activeSimulation.input_scenario.assumption_profile,
          zone_id: zoneSlug,
        }
      : { zone_id: zoneSlug };

    Promise.all([fetchZoneDetail(zoneSlug), fetchRecommendations(scenarioQuery)])
      .then(([z, recRes]) => {
        if (!active) return;
        setZoneDetail(z);
        setRecs(recRes.recommendations[0] || null);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : "Failed to load zone details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [zoneSlug, activeSimulation]);

  const effectiveTemp = simMatch ? simMatch.effective_temp_c : zoneDetail?.temp_c;
  const riskScore = simMatch ? simMatch.risk.risk_score : baselineMatch?.risk_score ?? zoneDetail?.risk_score;
  const riskDirect = simMatch ? simMatch.risk.risk_direct : baselineMatch?.risk_direct ?? zoneDetail?.risk_direct;
  const cascadeContribution = simMatch
    ? simMatch.risk.cascade_contribution
    : baselineMatch?.cascade_contribution ?? (zoneDetail ? zoneDetail.cascade_strength * 0.1 : 0);
  const rank = simMatch ? simMatch.risk.scenario_rank : baselineMatch?.scenario_rank ?? zoneDetail?.rank;
  const rankChange = simMatch ? simMatch.risk.rank_change : 0;
  const riskLevel = simMatch?.risk.risk_level ?? baselineMatch?.risk_level ?? "moderate";

  const stresses = simMatch
    ? simMatch.final_stress
    : zoneDetail
      ? {
          power_stress: zoneDetail.power_stress,
          water_stress: zoneDetail.water_stress,
          transport_stress: zoneDetail.transport_stress,
          hospital_stress: zoneDetail.hospital_stress,
        }
      : null;

  const surfaceCls = dark
    ? "border-[#252C38] bg-[#151A22] text-[#F4F1EA]"
    : "border-[#DED9CE] bg-white text-[#141923]";
  const mutedCls = dark ? "text-[#94A0B3]" : "text-[#525F70]";
  const dividerCls = dark ? "border-[#252C38]" : "border-[#ECE8DF]";

  return (
    <div className={`flex h-full flex-col rounded border ${surfaceCls}`}>
      <div className={`flex items-start justify-between border-b px-4 py-3.5 ${dividerCls}`}>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-semibold">
              {zoneDetail?.name || simMatch?.zone || zoneSlug}
            </h3>
            <RiskBadge level={riskLevel} />
          </div>
          {zoneDetail && (
            <p className={`mt-1 flex items-center gap-1.5 font-mono-num text-[11px] ${mutedCls}`}>
              <MapPin className="h-3 w-3" />
              {zoneDetail.lat.toFixed(5)}, {zoneDetail.lng.toFixed(5)} (anchor point)
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`rounded p-1 transition hover:opacity-80 ${mutedCls}`}
          aria-label="Close zone panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {loading && <p className={`text-xs ${mutedCls}`}>Fetching zone telemetry…</p>}
        {err && <p className="text-xs text-[#B91C1C]">{err}</p>}

        {!loading && !err && (
          <>
            {/* Key numeric summary */}
            <div className={`grid grid-cols-2 gap-3 border-b pb-3 ${dividerCls}`}>
              <div>
                <p className={`text-[11px] uppercase tracking-wider ${mutedCls}`}>Risk Score</p>
                <p className="mt-0.5 font-mono-num text-xl font-semibold">
                  {fmtScore(riskScore, 3)}
                </p>
              </div>
              <div>
                <p className={`text-[11px] uppercase tracking-wider ${mutedCls}`}>Rank / Shift</p>
                <div className="mt-0.5 flex items-center gap-2 font-mono-num text-xl font-semibold">
                  <span>#{rank ?? "—"}</span>
                  {simMatch && <RankDeltaPill change={rankChange} />}
                </div>
              </div>
              <div>
                <p className={`text-[11px] ${mutedCls}`}>Direct Risk</p>
                <p className="font-mono-num text-sm font-medium">{fmtScore(riskDirect, 3)}</p>
              </div>
              <div>
                <p className={`text-[11px] ${mutedCls}`}>Cascade Contribution</p>
                <p className="font-mono-num text-sm font-medium text-[#8B7CE0]">
                  {fmtScore(cascadeContribution, 3)}
                </p>
              </div>
              <div>
                <p className={`text-[11px] ${mutedCls}`}>Scenario Temp</p>
                <p className="font-mono-num text-sm font-medium text-[#D95D24]">
                  {fmtTemp(effectiveTemp)}
                </p>
              </div>
              <div>
                <p className={`text-[11px] ${mutedCls}`}>Exposure / Capacity</p>
                <p className={`text-[11px] ${mutedCls}`}>Unobserved (not zero)</p>
              </div>
            </div>

            {/* Sector bars */}
            {stresses && (
              <div className={`space-y-2.5 border-b pb-3 ${dividerCls}`}>
                <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedCls}`}>
                  Infrastructure Stress [0–1]
                </p>
                {(["power", "water", "transport", "hospital"] as const).map((k) => {
                  const meta = SECTOR_META[k];
                  const val = stresses[meta.stressKey];
                  return (
                    <div key={k}>
                      <div className="flex justify-between text-xs">
                        <span>{meta.label}</span>
                        <span className="font-mono-num font-medium">{val.toFixed(3)}</span>
                      </div>
                      <div
                        className={`mt-1 h-1.5 w-full overflow-hidden rounded-sm ${
                          dark ? "bg-[#252C38]" : "bg-[#ECE8DF]"
                        }`}
                      >
                        <div
                          className="h-full transition-all duration-300"
                          style={{ width: `${val * 100}%`, backgroundColor: meta.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Vulnerability explanation */}
            <div className={`space-y-1.5 border-b pb-3 ${dividerCls}`}>
              <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedCls}`}>
                Vulnerability Drivers
              </p>
              <p className="text-xs leading-relaxed">
                {simMatch?.risk.why_ranked ||
                  baselineMatch?.why_ranked ||
                  "Composite score derived from weighted sector stresses and baseline cascade strength."}
              </p>
              {simMatch && (
                <p className={`text-[11px] leading-relaxed ${mutedCls}`}>
                  {simMatch.cascade.dependency_chain_explanation}
                </p>
              )}
            </div>

            {/* Recommendations */}
            {recs && (
              <div className="space-y-2">
                <p className={`text-[11px] font-medium uppercase tracking-wider ${mutedCls}`}>
                  Preparedness Guidance
                </p>
                <ul className="space-y-1.5 text-xs">
                  {recs.recommended_actions.slice(0, 4).map((act, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#D95D24]" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
                <p className={`text-[10px] italic ${mutedCls}`}>{recs.disclaimer}</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
