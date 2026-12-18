import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  GitBranch,
  Layers,
  ListChecks,
  Map as MapIcon,
  Menu,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useHeatAfter } from "../../hooks/useHeatAfterContext";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: Compass },
  { to: "/map", label: "Heat Map", icon: MapIcon },
  { to: "/simulate", label: "Simulations", icon: SlidersHorizontal },
  { to: "/cascade", label: "Cascade Intelligence", icon: GitBranch },
  { to: "/risk", label: "Risk Analysis", icon: BarChart3 },
  { to: "/uncertainty", label: "Uncertainty", icon: Layers },
  { to: "/recommendations", label: "Recommendations", icon: ListChecks },
  { to: "/about", label: "About & Data", icon: BookOpen },
];

interface AppShellProps {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  darkSurface?: boolean;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  subtitle,
  actions,
  darkSurface = false,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { backendOnline, health, metadata, rootInfo, activeSimulation, clearActiveSimulation } =
    useHeatAfter();

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0E1116] text-[#F4F1EA]">
      <div>
        <div className="border-b border-[#252C38] px-5 py-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-[#F4F1EA]">
                HEATAFTER
              </span>
              <p className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-[#94A0B3]">
                Urban Heat Intelligence
              </p>
            </div>
            <button
              type="button"
              className="rounded p-1 text-[#94A0B3] hover:text-white lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded border border-[#252C38] bg-[#151A22] px-2.5 py-1.5 text-xs">
            <span className="h-2 w-2 rounded-full bg-[#D95D24]" />
            <span className="font-medium text-[#F4F1EA]">Hyderabad Pilot</span>
            <span className="ml-auto font-mono-num text-[10px] text-[#94A0B3]">PS 8.3</span>
          </div>
        </div>

        <nav className="space-y-0.5 px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded px-3 py-2 text-[13px] font-medium transition ${
                    isActive
                      ? "bg-[#1C232E] text-[#F4F1EA] border-l-2 border-[#D95D24]"
                      : "text-[#94A0B3] hover:bg-[#151A22] hover:text-[#F4F1EA]"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-[#252C38] px-4 py-4 text-[11px] text-[#94A0B3]">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Backend API
          </span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono-num ${
              backendOnline ? "text-emerald-400" : "text-red-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendOnline ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            {backendOnline ? "Connected" : "Offline"}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span>Dataset</span>
          <span className="font-mono-num text-[#CBD5E1]">
            {health ? `${health.zones_loaded} zones` : "—"}
          </span>
        </div>

        <div className="rounded border border-[#252C38] bg-[#151A22] px-2.5 py-2 text-[10px] leading-snug text-[#94A0B3]">
          <p className="font-medium text-[#CBD5E1]">Synthetic / Hybrid Demo</p>
          <p className="mt-0.5 font-mono-num">
            {metadata?.dataset_version || "v2"} · API {rootInfo?.version || "0.2.0"}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F4EF] text-[#141923]">
      {/* Desktop fixed slim sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#252C38] lg:block lg:sticky lg:top-0 lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[80vw]">{SidebarContent}</div>
        </div>
      )}

      {/* Main content area */}
      <div
        className={`flex min-w-0 flex-1 flex-col ${
          darkSurface ? "bg-[#0E1116] text-[#F4F1EA]" : "bg-[#F6F4EF] text-[#141923]"
        }`}
      >
        <header
          className={`border-b px-4 py-4 sm:px-6 lg:px-8 ${
            darkSurface
              ? "border-[#252C38] bg-[#0E1116]"
              : "border-[#DED9CE] bg-[#F6F4EF]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className={`mt-0.5 rounded border p-1.5 lg:hidden ${
                  darkSurface
                    ? "border-[#252C38] text-[#F4F1EA]"
                    : "border-[#DED9CE] text-[#141923]"
                }`}
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="font-display text-xl font-semibold sm:text-2xl">{title}</h1>
                <p
                  className={`mt-0.5 text-sm ${
                    darkSurface ? "text-[#94A0B3]" : "text-[#525F70]"
                  }`}
                >
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeSimulation && (
                <div
                  className={`flex items-center gap-2 rounded border px-2.5 py-1 text-xs ${
                    darkSurface
                      ? "border-[#D95D24]/50 bg-[#D95D24]/15 text-[#FDBA74]"
                      : "border-[#D95D24]/40 bg-[#D95D24]/10 text-[#9A3412]"
                  }`}
                >
                  <span className="font-mono-num font-medium">
                    Active Scenario: {activeSimulation.input_scenario.scenario_name} (
                    {activeSimulation.input_scenario.assumption_profile})
                  </span>
                  <button
                    type="button"
                    onClick={clearActiveSimulation}
                    className="underline hover:opacity-80"
                  >
                    Reset
                  </button>
                </div>
              )}
              {actions}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
};
