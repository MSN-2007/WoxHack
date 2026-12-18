import type { RiskLevel } from "../types/api";

export const SECTOR_META = {
  power: {
    label: "Electricity",
    stressKey: "power_stress" as const,
    color: "#2563EB",
    rgb: [37, 99, 235] as [number, number, number],
  },
  water: {
    label: "Water",
    stressKey: "water_stress" as const,
    color: "#0D9488",
    rgb: [13, 148, 136] as [number, number, number],
  },
  transport: {
    label: "Transportation",
    stressKey: "transport_stress" as const,
    color: "#B45309",
    rgb: [180, 83, 9] as [number, number, number],
  },
  hospital: {
    label: "Healthcare",
    stressKey: "hospital_stress" as const,
    color: "#DC2626",
    rgb: [220, 38, 38] as [number, number, number],
  },
};

export function riskBadgeStyle(level: RiskLevel): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (level) {
    case "critical":
      return {
        bg: "bg-[#B91C1C]/10",
        text: "text-[#B91C1C]",
        border: "border-[#B91C1C]/30",
        dot: "#B91C1C",
      };
    case "high":
      return {
        bg: "bg-[#D95D24]/10",
        text: "text-[#C2410C]",
        border: "border-[#D95D24]/30",
        dot: "#D95D24",
      };
    case "moderate":
      return {
        bg: "bg-[#D97706]/10",
        text: "text-[#B45309]",
        border: "border-[#D97706]/30",
        dot: "#D97706",
      };
    case "low":
    default:
      return {
        bg: "bg-[#15803D]/10",
        text: "text-[#15803D]",
        border: "border-[#15803D]/30",
        dot: "#15803D",
      };
  }
}

export function fmtScore(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toFixed(digits);
}

export function fmtSigned(val: number | null | undefined, digits = 3): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  const prefix = val > 0 ? "+" : "";
  return `${prefix}${val.toFixed(digits)}`;
}

export function fmtTemp(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return `${val.toFixed(1)}°C`;
}

export function riskColorHex(score: number): string {
  if (score >= 0.7) return "#B91C1C";
  if (score >= 0.6) return "#D95D24";
  if (score >= 0.45) return "#D97706";
  return "#15803D";
}
