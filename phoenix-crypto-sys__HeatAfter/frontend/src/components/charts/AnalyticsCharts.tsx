import React, { useState } from "react";
import type { RiskBreakdown, SimulatedZone, ZoneUncertainty } from "../../types/api";
import { riskColorHex } from "../../utils/format";

/** Horizontal ranking bar chart decomposed into Direct Risk + Cascade Contribution */
export const HorizontalRankingChart: React.FC<{
  rankings: RiskBreakdown[];
  onSelectZone?: (zoneSlug: string) => void;
}> = ({ rankings, onSelectZone }) => {
  const [hovered, setHovered] = useState<string | null>(null);

  if (!rankings.length) {
    return <p className="text-sm text-[#525F70]">No ranking records available.</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525F70]">
        <span>Composite Risk Score [0.00 – 1.00]</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#D95D24]" /> Direct Risk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#6D5CAE]" /> Cascade Contribution
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        {rankings.map((r) => {
          const directPct = Math.min(100, r.risk_direct * 100);
          const cascadePct = Math.min(100 - directPct, r.cascade_contribution * 100);
          const isHover = hovered === r.zone_slug;

          return (
            <button
              key={r.zone_slug}
              type="button"
              onMouseEnter={() => setHovered(r.zone_slug)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectZone?.(r.zone_slug)}
              className={`group flex w-full items-center gap-3 rounded px-2 py-1 text-left transition ${
                isHover ? "bg-[#ECE8DF]" : "hover:bg-[#ECE8DF]/60"
              }`}
            >
              <span className="w-6 shrink-0 font-mono-num text-xs text-[#525F70]">
                #{r.scenario_rank}
              </span>
              <span className="w-40 shrink-0 truncate text-xs font-medium text-[#141923]">
                {r.zone}
              </span>
              <div className="relative h-3.5 flex-1 overflow-hidden rounded-sm bg-[#E5E0D5]">
                <div
                  className="absolute left-0 top-0 h-full transition-all duration-300"
                  style={{
                    width: `${directPct}%`,
                    backgroundColor: riskColorHex(r.risk_score),
                  }}
                />
                {cascadePct > 0 && (
                  <div
                    className="absolute top-0 h-full bg-[#6D5CAE] transition-all duration-300"
                    style={{
                      left: `${directPct}%`,
                      width: `${cascadePct}%`,
                    }}
                  />
                )}
              </div>
              <span className="w-12 shrink-0 text-right font-mono-num text-xs font-semibold text-[#141923]">
                {r.risk_score.toFixed(3)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** Grouped bar chart comparing the 4 infrastructure sector stresses across zones */
export const GroupedSectorChart: React.FC<{
  zones: {
    zone: string;
    zone_slug: string;
    power_stress: number;
    water_stress: number;
    transport_stress: number;
    hospital_stress: number;
  }[];
}> = ({ zones }) => {
  if (!zones.length) return null;
  const subset = zones.slice(0, 8);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525F70]">
        <span>Normalized Sector Stress [0.00 – 1.00] (Top {subset.length} Zones)</span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2563EB]" /> Electricity
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0D9488]" /> Water
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#B45309]" /> Transport
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#DC2626]" /> Healthcare
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {subset.map((z) => {
          const bars = [
            { label: "Elec", val: z.power_stress, color: "#2563EB" },
            { label: "Water", val: z.water_stress, color: "#0D9488" },
            { label: "Trans", val: z.transport_stress, color: "#B45309" },
            { label: "Health", val: z.hospital_stress, color: "#DC2626" },
          ];
          return (
            <div
              key={z.zone_slug}
              className="rounded border border-[#DED9CE] bg-white p-3"
            >
              <p className="truncate text-xs font-semibold text-[#141923]">{z.zone}</p>
              <div className="mt-2 space-y-1">
                {bars.map((b) => (
                  <div key={b.label} className="flex items-center gap-2">
                    <span className="w-11 text-[10px] font-medium text-[#525F70]">{b.label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-sm bg-[#ECE8DF]">
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${b.val * 100}%`, backgroundColor: b.color }}
                      />
                    </div>
                    <span className="w-9 text-right font-mono-num text-[10px] text-[#141923]">
                      {b.val.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** Slope / comparison visualization for baseline vs simulated zone rankings */
export const BaselineVsScenarioRankChart: React.FC<{
  results: SimulatedZone[];
}> = ({ results }) => {
  if (!results.length) return null;

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-12 border-b border-[#DED9CE] pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#525F70]">
        <span className="col-span-5">Zone</span>
        <span className="col-span-2 text-center">Baseline</span>
        <span className="col-span-2 text-center">Scenario</span>
        <span className="col-span-3 text-right">Shift</span>
      </div>
      {results.map((item) => {
        const diff = item.risk.rank_change;
        return (
          <div
            key={item.zone_slug}
            className="grid grid-cols-12 items-center border-b border-[#ECE8DF] py-1.5 text-xs"
          >
            <span className="col-span-5 truncate font-medium text-[#141923]">{item.zone}</span>
            <span className="col-span-2 text-center font-mono-num text-[#525F70]">
              #{item.baseline_rank}
            </span>
            <span className="col-span-2 text-center font-mono-num font-semibold text-[#141923]">
              #{item.risk.scenario_rank}
            </span>
            <span
              className={`col-span-3 text-right font-mono-num font-medium ${
                diff > 0
                  ? "text-[#B91C1C]"
                  : diff < 0
                    ? "text-[#15803D]"
                    : "text-[#525F70]"
              }`}
            >
              {diff > 0 ? `↑ +${diff}` : diff < 0 ? `↓ ${diff}` : "— 0"}
            </span>
          </div>
        );
      })}
    </div>
  );
};

/** Uncertainty range plot for LOW -> CENTRAL -> HIGH assumption sensitivity */
export const UncertaintyRangeChart: React.FC<{
  items: ZoneUncertainty[];
}> = ({ items }) => {
  if (!items.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525F70]">
        <span>Scenario Risk Range Across Assumption Profiles [0.00 – 1.00]</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" /> LOW
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6D5CAE]" /> CENTRAL
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" /> HIGH
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((z) => {
          const low = z.risk_scores.LOW * 100;
          const central = z.risk_scores.CENTRAL * 100;
          const high = z.risk_scores.HIGH * 100;
          const left = Math.min(low, high);
          const width = Math.max(1.5, Math.abs(high - low));

          return (
            <div
              key={z.zone_slug}
              className="flex flex-wrap items-center gap-3 rounded border border-[#DED9CE] bg-white px-3 py-2"
            >
              <div className="w-44 shrink-0">
                <p className="truncate text-xs font-semibold text-[#141923]">{z.zone}</p>
                <p className="font-mono-num text-[10px] text-[#525F70]">
                  Ranks #{z.rankings.LOW}/#{z.rankings.CENTRAL}/#{z.rankings.HIGH}
                </p>
              </div>

              <div className="relative h-5 min-w-[180px] flex-1">
                <div className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-[#DED9CE]" />
                {/* 0.60 high-risk threshold marker */}
                <div
                  className="absolute bottom-0 top-0 w-px border-l border-dashed border-[#B91C1C]/40"
                  style={{ left: "60%" }}
                  title="0.60 high-risk threshold"
                />
                {/* Range bar */}
                <div
                  className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-[#6D5CAE]/30"
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
                {/* LOW dot */}
                <span
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#0D9488]"
                  style={{ left: `${low}%` }}
                  title={`LOW: ${z.risk_scores.LOW.toFixed(3)}`}
                />
                {/* CENTRAL dot */}
                <span
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#6D5CAE]"
                  style={{ left: `${central}%` }}
                  title={`CENTRAL: ${z.risk_scores.CENTRAL.toFixed(3)}`}
                />
                {/* HIGH dot */}
                <span
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#B91C1C]"
                  style={{ left: `${high}%` }}
                  title={`HIGH: ${z.risk_scores.HIGH.toFixed(3)}`}
                />
              </div>

              <div className="w-36 shrink-0 text-right font-mono-num text-[11px]">
                <span className="text-[#141923] font-semibold">
                  {z.risk_scores.LOW.toFixed(2)}–{z.risk_scores.HIGH.toFixed(2)}
                </span>
                <span className="ml-2 text-[#6D5CAE]">Δ{z.risk_range.toFixed(3)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
