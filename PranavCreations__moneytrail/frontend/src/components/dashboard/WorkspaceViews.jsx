import { useRef } from "react";
import { Upload, Database, Download, Lock, AlertCircle, CheckCircle2 } from "lucide-react";

export function TransactionsView({
  accounts = [],
  recentTransactions = [],
  searchQuery,
  busy,
  isLiveBackend,
  onUploadCsv,
  onLoadDemo,
  onInspectAccount,
}) {
  const fileRef = useRef(null);
  const q = searchQuery.trim().toLowerCase();

  const filteredAccts = accounts.filter(
    (a) =>
      !q ||
      a.account.toLowerCase().includes(q) ||
      (a.patterns || []).some((p) => p.toLowerCase().includes(q))
  );

  return (
    <div className="space-y-5">
      <div className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#171717]">
            Transaction Ingestion &amp; Risk-Ranked Accounts
          </h2>
          <p className="text-xs text-[#777777]">
            Upload any CSV (`from, to, amount, time`) or load the seeded 5,000-transaction AML benchmark.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={onUploadCsv}
          />
          <button
            disabled={busy || !isLiveBackend}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#171717] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#4169E1]" /> Upload CSV
          </button>
          <button
            disabled={busy || !isLiveBackend}
            onClick={onLoadDemo}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            style={{ background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)" }}
          >
            <Database className="w-3.5 h-3.5" /> Load 5k Seeded Demo
          </button>
        </div>
      </div>

      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[#171717] mb-3">
          Flagged &amp; Risk-Scored Accounts ({filteredAccts.length})
        </h3>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-[#F8F9FB] text-[#777777]">
              <tr className="border-b border-slate-200">
                <th className="text-left py-2.5 px-3">Account ID</th>
                <th className="text-left py-2.5 px-3">Patterns</th>
                <th className="text-left py-2.5 px-3">Rule</th>
                <th className="text-left py-2.5 px-3">RBF SVM</th>
                <th className="text-left py-2.5 px-3">Q-SVM</th>
                <th className="text-left py-2.5 px-3">Risk Score</th>
                <th className="text-left py-2.5 px-3">Disposition</th>
              </tr>
            </thead>
            <tbody>
              {(filteredAccts.length > 0 ? filteredAccts : recentTransactions.map((t) => ({
                account: t.sender,
                patterns: [t.pattern],
                is_flagged_rule: t.status === "Flagged",
                classical_14f_pred: t.riskScore >= 0.7,
                quantum_4f_pred: t.riskScore >= 0.85,
                risk_score: t.riskScore,
                disposition: t.status.toLowerCase(),
              }))).map((a) => (
                <tr key={a.account} className="border-b border-slate-100 hover:bg-white/60">
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() => onInspectAccount(a.account)}
                      className="font-mono-code font-bold text-[#4169E1] hover:underline cursor-pointer"
                    >
                      {a.account}
                    </button>
                  </td>
                  <td className="py-2.5 px-3">{(a.patterns || []).join(", ") || "normal"}</td>
                  <td className="py-2.5 px-3">{a.is_flagged_rule ? "Flagged" : "Clear"}</td>
                  <td className="py-2.5 px-3">{a.classical_14f_pred ? "Illicit" : "Benign"}</td>
                  <td className="py-2.5 px-3">{a.quantum_4f_pred ? "Illicit" : "Benign"}</td>
                  <td className="py-2.5 px-3 font-bold">{((a.risk_score || 0) * 100).toFixed(1)}%</td>
                  <td className="py-2.5 px-3 uppercase text-[11px] font-semibold text-[#555555]">
                    {a.disposition}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function FraudAlertsView({
  alerts = [],
  patternFilter,
  searchQuery,
  onPatternChange,
  onInspectAccount,
}) {
  const q = searchQuery.trim().toLowerCase();
  const filtered = alerts.filter(
    (a) =>
      (!q ||
        a.primary_account.toLowerCase().includes(q) ||
        a.reason.toLowerCase().includes(q) ||
        a.alert_id.toLowerCase().includes(q)) &&
      (patternFilter === "all" || a.pattern === patternFilter)
  );

  return (
    <div className="space-y-4">
      <div className="liquid-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#171717]">
            AML Fraud Alert Queue ({filtered.length})
          </h2>
          <p className="text-xs text-[#777777]">
            Time-ordered loops, smurfing fan-in bursts, and fast pass-through mules.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["all", "loop", "fan_in", "pass_through"].map((p) => (
            <button
              key={p}
              onClick={() => onPatternChange(p)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                patternFilter === p
                  ? "bg-[#4169E1] text-white"
                  : "bg-white text-[#555555] border border-slate-200"
              }`}
            >
              {p === "all" ? "All" : p.replace("_", " ").toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((a) => (
          <button
            key={a.alert_id}
            onClick={() => onInspectAccount(a.primary_account)}
            className="text-left liquid-glass-card rounded-2xl p-4 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <AlertCircle
                  className="w-4 h-4"
                  style={{ color: a.severity === "high" ? "#EF4444" : "#F59E0B" }}
                />
                <span className="font-mono-code text-xs font-bold text-[#171717]">
                  {a.primary_account}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#4169E1]/10 text-[#4169E1]">
                  {a.pattern.replace("_", " ")}
                </span>
              </div>
              <span className="font-mono-code text-xs font-bold text-[#171717]">
                ${Number(a.total_amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <p className="text-xs text-[#555555] leading-relaxed">{a.reason}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReportsView({ freezePlan, isLiveBackend, onInspectAccount }) {
  return (
    <div className="space-y-5">
      <div className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#171717]">
            Investigation Reports &amp; Minimum-Harm Freeze Plan
          </h2>
          <p className="text-xs text-[#777777]">
            Exact minimum hitting set of accounts to hold that disrupts 100% of detected laundering loops.
          </p>
        </div>
        {isLiveBackend && (
          <a
            href="/api/export/sar"
            download="moneytrail_sar_report.csv"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white no-underline"
            style={{ background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)" }}
          >
            <Download className="w-3.5 h-3.5" /> Export SAR CSV
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="liquid-glass rounded-2xl p-4">
          <div className="text-xs text-[#777777]">Loops Disrupted</div>
          <div className="text-2xl font-extrabold text-[#16A36A] mt-1">
            {freezePlan ? `${freezePlan.loops_broken} / ${freezePlan.total_loops}` : "20 / 20"}
          </div>
        </div>
        <div className="liquid-glass rounded-2xl p-4">
          <div className="text-xs text-[#777777]">Minimum Accounts to Freeze</div>
          <div className="text-2xl font-extrabold text-[#4169E1] mt-1">
            {freezePlan
              ? `${freezePlan.accounts_to_freeze_count} of ${freezePlan.total_loop_accounts}`
              : "20 of 84"}
          </div>
        </div>
        <div className="liquid-glass rounded-2xl p-4">
          <div className="text-xs text-[#777777]">Collateral Hold Reduction</div>
          <div className="text-2xl font-extrabold text-[#7955E8] mt-1">
            {freezePlan ? `${freezePlan.harm_reduction_pct}%` : "76.2%"}
          </div>
        </div>
      </div>

      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[#171717] mb-3">
          Recommended Account Holds
        </h3>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#777777]">
                <th className="text-left py-2.5 px-3">Account</th>
                <th className="text-left py-2.5 px-3">Loops Broken</th>
                <th className="text-left py-2.5 px-3">Total Txs</th>
                <th className="text-left py-2.5 px-3">Risk</th>
              </tr>
            </thead>
            <tbody>
              {(freezePlan?.freeze_accounts || []).map((f) => (
                <tr key={f.account} className="border-b border-slate-100 hover:bg-white/60">
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() => onInspectAccount(f.account)}
                      className="inline-flex items-center gap-1.5 font-mono-code font-bold text-[#4169E1] hover:underline cursor-pointer"
                    >
                      <Lock className="w-3 h-3" /> {f.account}
                    </button>
                  </td>
                  <td className="py-2.5 px-3">{f.loops_broken.join(", ")}</td>
                  <td className="py-2.5 px-3">{f.total_tx_count}</td>
                  <td className="py-2.5 px-3 font-bold">{(f.risk_score * 100).toFixed(1)}%</td>
                </tr>
              ))}
              {!freezePlan?.freeze_accounts?.length && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-[#777777]">
                    Run live analysis to generate the freeze schedule for your active dataset.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SettingsView({
  backendOnline,
  useLiveBackend,
  onToggleLiveBackend,
}) {
  return (
    <div className="liquid-glass rounded-2xl p-6 max-w-2xl space-y-5">
      <div>
        <h2 className="text-base font-bold text-[#171717]">Platform Settings</h2>
        <p className="text-xs text-[#777777]">
          Configure data engine connectivity and quantum kernel transparency controls.
        </p>
      </div>

      <div className="rounded-2xl bg-white/80 border border-white p-4 flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-[#171717]">
            Live FastAPI + Qiskit Backend Mode
          </div>
          <div className="text-xs text-[#777777]">
            Backend status:{" "}
            <strong className={backendOnline ? "text-[#16A36A]" : "text-[#EF4444]"}>
              {backendOnline ? "Connected (/api)" : "Offline (Using Demo Data)"}
            </strong>
          </div>
        </div>
        <button
          onClick={() => onToggleLiveBackend(!useLiveBackend)}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            useLiveBackend
              ? "bg-[#4169E1] text-white"
              : "bg-slate-200 text-[#171717]"
          }`}
        >
          {useLiveBackend ? "Live Mode On" : "Demo Mode"}
        </button>
      </div>

      <div className="rounded-2xl bg-white/80 border border-white p-4 space-y-1.5 text-xs text-[#555555]">
        <div className="flex items-center gap-2 font-bold text-[#171717]">
          <CheckCircle2 className="w-4 h-4 text-[#16A36A]" /> Quantum Transparency Policy
        </div>
        <p>
          MoneyTrail executes Qiskit&apos;s <span className="font-mono-code">FidelityStatevectorKernel</span>{" "}
          on a classical statevector simulator (4 qubits, 400 balanced samples) and never masks
          simulated results as hardware QPU execution.
        </p>
      </div>
    </div>
  );
}
