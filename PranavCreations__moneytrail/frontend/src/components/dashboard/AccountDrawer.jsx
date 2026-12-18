import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ShieldAlert, CheckCircle2 } from "lucide-react";

const DISPOSITIONS = [
  { key: "open", label: "Open" },
  { key: "under_review", label: "Under Review" },
  { key: "frozen", label: "Freeze Hold" },
  { key: "escalated_sar", label: "Escalate SAR" },
  { key: "dismissed", label: "Dismissed" },
];

export default function AccountDrawer({
  accountDetail,
  onClose,
  onSaveDisposition,
  saving,
  isLiveBackend,
}) {
  const [status, setStatus] = useState("open");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (accountDetail) {
      setStatus(accountDetail.disposition || "open");
      setNote(accountDetail.disposition_note || "");
    }
  }, [accountDetail]);

  return (
    <AnimatePresence>
      {accountDetail && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-xs"
        >
          <div className="flex-1" onClick={onClose} />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="w-full max-w-xl bg-[#F8F9FB] border-l border-white shadow-2xl h-full overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#4169E1]">
                  Why Flagged · Account Dossier
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[#171717]">
                  {accountDetail.account}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-white border border-slate-200 text-[#777777] hover:text-[#171717] cursor-pointer"
                aria-label="Close account dossier"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  accountDetail.is_flagged_rule
                    ? "bg-[#EF4444]/12 text-[#EF4444]"
                    : "bg-[#16A36A]/12 text-[#16A36A]"
                }`}
              >
                Rule Engine: {accountDetail.is_flagged_rule ? "FLAGGED" : "CLEAR"}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  accountDetail.classical_14f_pred
                    ? "bg-[#4169E1]/12 text-[#4169E1]"
                    : "bg-[#16A36A]/12 text-[#16A36A]"
                }`}
              >
                RBF SVM: {accountDetail.classical_14f_pred ? "ILLICIT" : "BENIGN"}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  accountDetail.quantum_4f_pred
                    ? "bg-[#7955E8]/15 text-[#7955E8]"
                    : "bg-[#16A36A]/12 text-[#16A36A]"
                }`}
              >
                Q-Kernel SVM: {accountDetail.quantum_4f_pred ? "ILLICIT" : "BENIGN"}
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-900 text-white">
                Risk {((accountDetail.risk_score || 0) * 100).toFixed(1)}%
              </span>
            </div>

            {/* Plain-English Reasons */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#777777]">
                Compliance Findings
              </div>
              {(accountDetail.reasons || []).map((r, i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-white border-l-4 border-[#4169E1] p-3.5 text-sm text-[#171717] shadow-xs flex gap-2.5"
                >
                  {accountDetail.is_flagged_rule ? (
                    <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
                  )}
                  <span>{r}</span>
                </div>
              ))}
            </div>

            {/* Disposition Controls */}
            {isLiveBackend && (
              <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#777777]">
                  Case Disposition (SQLite Persisted)
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs font-semibold text-[#171717]"
                  >
                    {DISPOSITIONS.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Analyst note..."
                    className="flex-1 min-w-[160px] rounded-xl border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-xs text-[#171717]"
                  />
                  <button
                    disabled={saving}
                    onClick={() => onSaveDisposition(accountDetail.account, status, note)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#4169E1] hover:bg-[#3457c7] disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            )}

            {/* Feature Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { label: "In/Out Balance", val: accountDetail.features?.in_out_balance_ratio ?? "-" },
                { label: "12h Burst Senders", val: accountDetail.features?.max_in_burst_12h ?? "-" },
                { label: "Rapid Pass Ratio", val: accountDetail.features?.rapid_pass_ratio ?? "-" },
                { label: "Peer Burst Max", val: accountDetail.features?.max_peer_in_burst_12h ?? "-" },
                { label: "SCC Size (log)", val: accountDetail.features?.in_scc_size ?? "-" },
                { label: "Total Txs", val: accountDetail.total_transactions ?? accountDetail.transactions?.length ?? 0 },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-white border border-slate-200/70 p-3">
                  <div className="text-[11px] text-[#777777]">{m.label}</div>
                  <div className="text-sm font-bold text-[#171717] mt-0.5">{m.val}</div>
                </div>
              ))}
            </div>

            {/* Transaction Timeline */}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#777777] mb-2">
                Recent Transactions
              </div>
              <div className="rounded-2xl bg-white border border-slate-200/80 overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F8F9FB] text-[#777777] sticky top-0">
                      <tr>
                        <th className="text-left p-2.5">Tx ID</th>
                        <th className="text-left p-2.5">Dir</th>
                        <th className="text-left p-2.5">Counterparty</th>
                        <th className="text-right p-2.5">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(accountDetail.transactions || []).slice(0, 60).map((t) => (
                        <tr key={t.tx_id} className="border-t border-slate-100">
                          <td className="p-2.5 font-mono-code text-[11px]">{t.tx_id}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                t.direction === "out"
                                  ? "bg-[#F59E0B]/15 text-[#D97706]"
                                  : "bg-[#16A36A]/15 text-[#16A36A]"
                              }`}
                            >
                              {t.direction.toUpperCase()}
                            </span>
                          </td>
                          <td className="p-2.5 font-mono-code">
                            {t.direction === "out" ? t.to : t.from}
                          </td>
                          <td className="p-2.5 text-right font-semibold">
                            ${Number(t.amount).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
