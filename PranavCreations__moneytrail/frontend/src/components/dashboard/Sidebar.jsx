import {
  LayoutDashboard,
  ArrowLeftRight,
  Network,
  Atom,
  ShieldAlert,
  FileText,
  Settings,
  ArrowLeft,
  X,
} from "lucide-react";
import BrandLogo from "../BrandLogo";

export const DASHBOARD_TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "transactions", label: "Transactions", icon: ArrowLeftRight },
  { id: "network", label: "Network Analysis", icon: Network },
  { id: "quantum", label: "Quantum Analysis", icon: Atom },
  { id: "alerts", label: "Fraud Alerts", icon: ShieldAlert },
  { id: "reports", label: "Investigation Reports", icon: FileText },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  onBackHome,
  alertCount = 0,
  mobileOpen,
  onCloseMobile,
}) {
  const navContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div>
        <div className="flex items-center justify-between px-2 pb-5 mb-4 border-b border-slate-200/70">
          <BrandLogo size={32} showSubtitle />
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-[#777777] hover:bg-white cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="space-y-1.5">
          {DASHBOARD_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  onSelectTab(tab.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? "text-white shadow-md"
                    : "text-[#555555] hover:text-[#171717] hover:bg-white/75"
                }`}
                style={
                  active
                    ? {
                        background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)",
                        boxShadow: "0 8px 20px -6px rgba(65, 105, 225, 0.45)",
                      }
                    : undefined
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </span>
                {tab.id === "alerts" && alertCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      active ? "bg-white/25 text-white" : "bg-[#EF4444]/12 text-[#EF4444]"
                    }`}
                  >
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200/70">
        <button
          onClick={onBackHome}
          className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#555555] hover:text-[#171717] hover:bg-white/80 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Landing Page
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 liquid-glass border-r border-white/80 min-h-screen sticky top-0 h-screen">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs" onClick={onCloseMobile} />
          <aside className="relative w-72 max-w-[85vw] liquid-glass h-full z-10">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
