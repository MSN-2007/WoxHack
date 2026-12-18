import { useEffect, useRef, useState } from "react";
import { Bell, Search, Menu, RefreshCw, UserCheck } from "lucide-react";

export default function TopBar({
  analystEmail,
  searchQuery,
  onSearchChange,
  backendOnline,
  isLiveMode,
  busy,
  busyLabel,
  alerts = [],
  onOpenMenu,
  onRefreshAnalysis,
  onSelectAlert,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 px-4 sm:px-6 pt-4 pb-2">
      <div className="liquid-glass rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMenu}
            className="lg:hidden p-2 rounded-xl bg-white/80 text-[#171717] border border-slate-200 cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div>
            <div className="text-sm font-bold text-[#171717]">
              Welcome back, AML Investigation Lead
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#777777]">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  backendOnline && isLiveMode ? "bg-[#16A36A]" : "bg-[#F59E0B]"
                }`}
              />
              <span>
                {backendOnline && isLiveMode
                  ? "Live FastAPI + Qiskit Statevector Engine"
                  : "Simulated Demo Dataset Mode"}
              </span>
              {busy && busyLabel && (
                <span className="text-[#4169E1] font-semibold">· {busyLabel}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-1 justify-end max-w-xl">
          <div className="relative flex-1 max-w-xs hidden sm:block">
            <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search account, tx ID, alert..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs text-[#171717] focus:outline-none focus:border-[#4169E1]"
            />
          </div>

          <button
            onClick={onRefreshAnalysis}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 border border-slate-200 text-xs font-semibold text-[#171717] hover:bg-white disabled:opacity-50 cursor-pointer"
            title="Re-run Qiskit & Graph Analysis"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#4169E1] ${busy ? "animate-spin" : ""}`} />
            <span className="hidden md:inline">Run Analysis</span>
          </button>

          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 rounded-xl bg-white/85 border border-slate-200 text-[#171717] hover:bg-white cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {alerts.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center">
                  {Math.min(9, alerts.length)}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[90vw] liquid-glass rounded-2xl p-3 shadow-xl z-40">
                <div className="text-xs font-bold text-[#171717] mb-2">
                  Latest High-Risk Signals
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {alerts.length === 0 ? (
                    <div className="text-xs text-[#777777] py-3 text-center">
                      No active alerts in current filter.
                    </div>
                  ) : (
                    alerts.slice(0, 5).map((a) => (
                      <button
                        key={a.alert_id}
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectAlert(a);
                        }}
                        className="w-full text-left rounded-xl bg-white/85 p-2.5 border border-slate-100 hover:border-[#4169E1] cursor-pointer"
                      >
                        <div className="flex justify-between text-xs font-bold text-[#171717]">
                          <span>{a.primary_account}</span>
                          <span className="text-[#EF4444]">
                            ${Number(a.total_amount).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#777777] line-clamp-2 mt-0.5">
                          {a.reason}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl bg-white/85 border border-slate-200">
            <div className="w-6 h-6 rounded-full bg-[#4169E1]/15 text-[#4169E1] flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-medium text-[#171717] truncate max-w-[165px]">
              {analystEmail || "analyst@moneytrail.ai"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
