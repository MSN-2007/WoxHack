import React from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Minus, RefreshCw } from "lucide-react";
import type { RiskLevel } from "../../types/api";
import { riskBadgeStyle } from "../../utils/format";

export const RiskBadge: React.FC<{ level: RiskLevel }> = ({ level }) => {
  const st = riskBadgeStyle(level);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider font-mono-num ${st.bg} ${st.text} ${st.border}`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: st.dot }} />
      {level}
    </span>
  );
};

export const RankDeltaPill: React.FC<{ change: number }> = ({ change }) => {
  if (change > 0) {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-xs font-medium text-[#B91C1C] font-mono-num"
        title="Moved up in risk priority compared to baseline"
      >
        <ArrowUp className="h-3 w-3" />+{change}
      </span>
    );
  }
  if (change < 0) {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-xs font-medium text-[#15803D] font-mono-num"
        title="Moved down in risk priority compared to baseline"
      >
        <ArrowDown className="h-3 w-3" />
        {change}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-xs text-[#525F70] font-mono-num" title="Unchanged vs baseline">
      <Minus className="h-3 w-3" />
    </span>
  );
};

export const ErrorStateBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div className="rounded border border-[#B91C1C]/30 bg-[#B91C1C]/5 p-5 text-[#141923]">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
        <div>
          <p className="font-display text-sm font-semibold text-[#B91C1C]">
            Backend Connection or Data Error
          </p>
          <p className="mt-1 text-sm text-[#525F70]">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded border border-[#141923]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#141923] transition hover:bg-[#ECE8DF]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry Connection
        </button>
      )}
    </div>
  </div>
);

export const LoadingPanel: React.FC<{ label?: string }> = ({
  label = "Loading Hyderabad scenario intelligence…",
}) => (
  <div className="flex min-h-[240px] flex-col items-center justify-center rounded border border-[#DED9CE] bg-white p-8 text-center">
    <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#D95D24] border-t-transparent" />
    <p className="mt-3 text-sm text-[#525F70]">{label}</p>
  </div>
);

export const TransparencyNotice: React.FC<{
  compact?: boolean;
}> = ({ compact = false }) => (
  <div className="rounded border border-[#DED9CE] bg-[#ECE8DF]/70 px-4 py-3 text-xs leading-relaxed text-[#525F70]">
    <span className="font-semibold text-[#141923]">Synthetic/Hybrid Scenario Basis:</span>{" "}
    {compact
      ? "14-zone Hyderabad demonstration inputs with locality anchor points (not live telemetry or polygon boundaries)."
      : "This platform uses the 14-zone Synthetic/Hybrid Hyderabad Demonstration Dataset (v2). Temperature and stress values are conditional scenario-model inputs—not verified real-time measurements, satellite LST, or statistically calibrated probabilities. Supplied coordinates are locality map anchors, not surveyed boundaries."}
  </div>
);
