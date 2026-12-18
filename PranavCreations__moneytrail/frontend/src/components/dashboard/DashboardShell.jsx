import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { apiFetchJson } from "../../api";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import OverviewView from "./OverviewView";
import NetworkAnalysisView from "./NetworkAnalysisView";
import QuantumAnalysisView from "./QuantumAnalysisView";
import AccountDrawer from "./AccountDrawer";
import {
  TransactionsView,
  FraudAlertsView,
  ReportsView,
  SettingsView,
} from "./WorkspaceViews";
import {
  DEMO_RECENT_ALERTS,
  DEMO_RECENT_TRANSACTIONS,
} from "../../data/demoData";

export default function DashboardShell({ analystEmail, onBackHome }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [backendOnline, setBackendOnline] = useState(false);
  const [useLiveBackend, setUseLiveBackend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [patternFilter, setPatternFilter] = useState("all");

  const [summary, setSummary] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [freezePlan, setFreezePlan] = useState(null);

  const [accountDetail, setAccountDetail] = useState(null);
  const [savingDisp, setSavingDisp] = useState(false);

  const isLiveMode = backendOnline && useLiveBackend;

  const loadWorkspaceData = async (pat = patternFilter) => {
    const [aj, gj, acj, fz] = await Promise.all([
      apiFetchJson(`/api/alerts?pattern=${encodeURIComponent(pat)}`),
      apiFetchJson(`/api/graph?pattern=${encodeURIComponent(pat)}&max_edges=320`),
      apiFetchJson("/api/accounts?only_flagged=false&limit=250"),
      apiFetchJson("/api/freeze-plan"),
    ]);
    setAlerts(aj.alerts || []);
    setGraphData(gj);
    setAccounts(acj.accounts || []);
    setFreezePlan(fz);
  };

  const runLiveAnalysis = async (pat = "all") => {
    setBusy(true);
    setBusyLabel("Running Qiskit Statevector & Graph Analysis...");
    setError("");
    try {
      const data = await apiFetchJson("/api/analyze", { method: "POST" });
      setSummary(data.summary);
      setComparison(data.model_comparison);
      await loadWorkspaceData(pat);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  const handleLoadDemo = async () => {
    setBusy(true);
    setBusyLabel("Loading seeded 5,000-tx dataset...");
    setError("");
    try {
      await apiFetchJson("/api/demo/load?seed=42", { method: "POST" });
      setPatternFilter("all");
      await runLiveAnalysis("all");
    } catch (err) {
      setError(err.message);
      setBusy(false);
      setBusyLabel("");
    }
  };

  const handleUploadCsv = async (evt) => {
    const file = evt.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setBusyLabel(`Uploading ${file.name}...`);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      await apiFetchJson("/api/upload", { method: "POST", body: form });
      setPatternFilter("all");
      await runLiveAnalysis("all");
    } catch (err) {
      setError(err.message);
      setBusy(false);
      setBusyLabel("");
    } finally {
      evt.target.value = "";
    }
  };

  const inspectAccount = async (acctId) => {
    if (!acctId) return;
    setError("");
    if (!isLiveMode) {
      setAccountDetail({
        account: acctId,
        is_flagged_rule: acctId.startsWith("ACC_"),
        classical_14f_pred: acctId.startsWith("ACC_"),
        quantum_4f_pred: acctId === "ACC_0142" || acctId === "ACC_0277",
        risk_score: acctId.startsWith("ACC_") ? 0.91 : 0.06,
        reasons: [
          acctId.startsWith("ACC_")
            ? `Demo profile: ${acctId} participates in a coordinated multi-hop layering path.`
            : "Demo profile: Verified merchant / payroll counterparty.",
        ],
        features: {
          in_out_balance_ratio: 0.94,
          max_in_burst_12h: 7,
          rapid_pass_ratio: 0.92,
          max_peer_in_burst_12h: 8,
          in_scc_size: 1.61,
        },
        transactions: DEMO_RECENT_TRANSACTIONS.map((t) => ({
          tx_id: t.tx_id,
          from: t.sender,
          to: t.receiver,
          amount: t.amount,
          time: t.time,
          direction: t.sender === acctId ? "out" : "in",
        })),
      });
      return;
    }

    try {
      setAccountDetail(
        await apiFetchJson(`/api/accounts/${encodeURIComponent(acctId)}`)
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const saveDisposition = async (acctId, status, note) => {
    setSavingDisp(true);
    setError("");
    try {
      const data = await apiFetchJson(
        `/api/accounts/${encodeURIComponent(acctId)}/disposition`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, note }),
        }
      );
      setAccountDetail((prev) =>
        prev
          ? {
              ...prev,
              disposition: data.status,
              disposition_note: data.note,
            }
          : prev
      );
      await loadWorkspaceData(patternFilter);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingDisp(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await apiFetchJson("/api/health");
        if (!cancelled) setBackendOnline(true);

        const mJson = await apiFetchJson("/api/metrics");
        if (mJson.has_run && !cancelled) {
          setSummary(mJson.summary);
          setComparison(mJson.model_comparison);
          await loadWorkspaceData("all");
        } else if (!cancelled) {
          await handleLoadDemo();
        }
      } catch {
        if (!cancelled) setBackendOnline(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectTab = (tab) => {
    setError("");
    setActiveTab(tab);
  };

  const handlePatternChange = async (pat) => {
    setPatternFilter(pat);
    if (isLiveMode) {
      await loadWorkspaceData(pat);
    }
  };

  const activeAlerts = isLiveMode ? alerts : DEMO_RECENT_ALERTS;

  // Build Recent Transactions rows from live graph edges (or demo fallback)
  const recentTransactions = useMemo(() => {
    if (!isLiveMode || !graphData?.edges?.length) {
      return DEMO_RECENT_TRANSACTIONS;
    }
    const acctRisk = new Map(accounts.map((a) => [a.account, a.risk_score]));
    const rows = graphData.edges.slice(0, 12).map((e) => {
      const d = e.data;
      const risk = Math.max(
        acctRisk.get(d.source) ?? 0,
        acctRisk.get(d.target) ?? 0
      );
      return {
        tx_id: d.id,
        sender: d.source,
        receiver: d.target,
        amount: d.amount,
        riskScore: risk || (d.is_alert_edge ? 0.88 : 0.12),
        status: d.is_alert_edge ? "Flagged" : risk >= 0.55 ? "Review" : "Cleared",
        time: d.time,
        pattern: d.patterns?.[0] || "normal",
      };
    });
    const q = searchQuery.trim().toLowerCase();
    return q
      ? rows.filter(
          (r) =>
            r.tx_id.toLowerCase().includes(q) ||
            r.sender.toLowerCase().includes(q) ||
            r.receiver.toLowerCase().includes(q)
        )
      : rows;
  }, [isLiveMode, graphData, accounts, searchQuery]);

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] ambient-mesh text-[#171717]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onBackHome={onBackHome}
        alertCount={isLiveMode && summary ? summary.alert_count : activeAlerts.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          analystEmail={analystEmail}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          backendOnline={backendOnline}
          isLiveMode={isLiveMode}
          busy={busy}
          busyLabel={busyLabel}
          alerts={activeAlerts}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onRefreshAnalysis={() =>
            isLiveMode ? runLiveAnalysis(patternFilter) : setActiveTab("quantum")
          }
          onSelectAlert={(a) => inspectAccount(a.primary_account)}
        />

        <main className="flex-1 p-4 sm:p-6 pt-3 max-w-7xl w-full mx-auto space-y-5">
          {error && (
            <div className="rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/30 px-4 py-3 text-xs font-medium text-[#EF4444] flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                className="p-1 rounded-lg hover:bg-[#EF4444]/15 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === "overview" && (
            <OverviewView
              summary={summary}
              comparison={comparison}
              recentTransactions={recentTransactions}
              alerts={activeAlerts}
              onInspectAccount={inspectAccount}
              isLiveBackend={isLiveMode}
            />
          )}

          {activeTab === "transactions" && (
            <TransactionsView
              accounts={accounts}
              recentTransactions={recentTransactions}
              searchQuery={searchQuery}
              busy={busy}
              isLiveBackend={isLiveMode}
              onUploadCsv={handleUploadCsv}
              onLoadDemo={handleLoadDemo}
              onInspectAccount={inspectAccount}
            />
          )}

          {activeTab === "network" && (
            <NetworkAnalysisView
              graphData={graphData}
              freezePlan={freezePlan}
              patternFilter={patternFilter}
              onPatternChange={handlePatternChange}
              onInspectAccount={inspectAccount}
              isLiveBackend={isLiveMode}
            />
          )}

          {activeTab === "quantum" && (
            <QuantumAnalysisView
              comparison={comparison}
              accounts={accounts}
              isLiveBackend={isLiveMode}
              onInspectAccount={inspectAccount}
            />
          )}

          {activeTab === "alerts" && (
            <FraudAlertsView
              alerts={activeAlerts}
              patternFilter={patternFilter}
              searchQuery={searchQuery}
              onPatternChange={handlePatternChange}
              onInspectAccount={inspectAccount}
            />
          )}

          {activeTab === "reports" && (
            <ReportsView
              freezePlan={freezePlan}
              isLiveBackend={isLiveMode}
              onInspectAccount={inspectAccount}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              backendOnline={backendOnline}
              useLiveBackend={useLiveBackend}
              onToggleLiveBackend={setUseLiveBackend}
            />
          )}
        </main>
      </div>

      <AccountDrawer
        accountDetail={accountDetail}
        onClose={() => setAccountDetail(null)}
        onSaveDisposition={saveDisposition}
        saving={savingDisp}
        isLiveBackend={isLiveMode}
      />
    </div>
  );
}
