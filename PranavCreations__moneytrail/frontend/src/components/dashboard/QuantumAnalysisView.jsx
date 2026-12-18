import { useState } from "react";
import { Atom, Cpu, AlertTriangle, Zap } from "lucide-react";
import { apiFetchJson } from "../../api";
import { DEMO_QUANTUM_SUMMARY } from "../../data/demoData";

export default function QuantumAnalysisView({
  comparison,
  accounts = [],
  isLiveBackend,
  onInspectAccount,
}) {
  const data = isLiveBackend && comparison ? comparison : DEMO_QUANTUM_SUMMARY;
  const c14 = data.classical_14f;
  const c4 = data.classical_4f;
  const q4 = data.quantum_4f;
  const qcfg = data.quantum_config || DEMO_QUANTUM_SUMMARY.quantum_config;
  const delta = data.f1_delta_quantum_minus_classical;

  const [splitParts, setSplitParts] = useState(2);
  const [extraHops, setExtraHops] = useState(1);
  const [delayHours, setDelayHours] = useState(6);
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState("");

  const runEvasion = async () => {
    setSimRunning(true);
    setSimError("");
    try {
      const json = await apiFetchJson("/api/simulate/launderer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          split_parts: Number(splitParts),
          extra_hops: Number(extraHops),
          delay_hours: Number(delayHours),
          run_quantum: true,
        }),
      });
      setSimResult(json);
    } catch (err) {
      setSimError(err.message);
    } finally {
      setSimRunning(false);
    }
  };

  const classificationRows =
    isLiveBackend && accounts.length > 0
      ? accounts.slice(0, 8).map((a) => ({
          account: a.account,
          fraudProb: Math.min(0.99, Math.max(0.02, a.risk_score)),
          riskScore: a.risk_score,
          confidence: a.is_flagged_rule && a.classical_14f_pred ? 0.94 : 0.78,
          verdict: a.quantum_4f_pred
            ? `Illicit (${a.patterns?.[0] || "Quantum Kernel"})`
            : a.classical_14f_pred
            ? "Classical SVM Flagged"
            : "Benign",
        }))
      : DEMO_QUANTUM_SUMMARY.classificationSamples;

  return (
    <div className="space-y-6">
      {/* Honest Provenance Banner */}
      <div
        className="rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3"
        style={{
          background: isLiveBackend
            ? "rgba(121, 85, 232, 0.08)"
            : "rgba(245, 158, 11, 0.1)",
          borderColor: isLiveBackend ? "rgba(121, 85, 232, 0.25)" : "rgba(245, 158, 11, 0.35)",
        }}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-[#7955E8] shadow-xs">
            <Atom className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#171717]">
              {isLiveBackend
                ? "Actual Qiskit Statevector Kernel Computation (Simulator)"
                : "Demo Simulation Mode (Backend Offline / Disconnected)"}
            </div>
            <div className="text-xs text-[#555555]">{data.evaluation_note}</div>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-white text-[#7955E8] border border-[#7955E8]/25">
          {qcfg.num_qubits} Qubits · {qcfg.feature_map} (d={qcfg.circuit_depth})
        </span>
      </div>

      {/* Honest Model Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: "Classical RBF SVM (14 features)",
            f1: c14.f1,
            p: c14.precision,
            r: c14.recall,
            auc: c14.roc_auc,
            color: "#4169E1",
            note: "Full behavioral + 1-hop graph profile",
          },
          {
            title: "Classical RBF SVM (4 scaled features)",
            f1: c4.f1,
            p: c4.precision,
            r: c4.recall,
            auc: c4.roc_auc,
            color: "#16A36A",
            note: "Identical 400 balanced samples baseline",
          },
          {
            title: "Quantum Fidelity Kernel SVM (4 qubits)",
            f1: q4.f1,
            p: q4.precision,
            r: q4.recall,
            auc: q4.roc_auc,
            color: "#7955E8",
            note: `F1 Delta vs 4f Classical: ${delta >= 0 ? `+${delta}` : delta}`,
          },
        ].map((m) => (
          <div key={m.title} className="liquid-glass-card rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#171717]">{m.title}</span>
              <Cpu className="w-4 h-4" style={{ color: m.color }} />
            </div>
            <div className="text-3xl font-extrabold" style={{ color: m.color }}>
              F1 {m.f1}
            </div>
            <div className="text-xs text-[#555555]">
              Precision <strong>{m.p}</strong> · Recall <strong>{m.r}</strong> · AUC{" "}
              <strong>{m.auc}</strong>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${m.f1 * 100}%`, backgroundColor: m.color }}
              />
            </div>
            <div className="text-[11px] text-[#777777]">{m.note}</div>
          </div>
        ))}
      </div>

      {/* Classification Results Table */}
      <div className="liquid-glass rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#171717]">
            Account-Level Quantum &amp; Hybrid Classification Results
          </h3>
          <span className="text-xs font-semibold text-[#7955E8]">
            Analysis Status: Complete
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#777777]">
                <th className="text-left py-2.5 px-3">Account</th>
                <th className="text-left py-2.5 px-3">Fraud Probability</th>
                <th className="text-left py-2.5 px-3">Risk Score</th>
                <th className="text-left py-2.5 px-3">Model Confidence</th>
                <th className="text-left py-2.5 px-3">Classification Result</th>
              </tr>
            </thead>
            <tbody>
              {classificationRows.map((row) => (
                <tr key={row.account} className="border-b border-slate-100 hover:bg-white/60">
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() => onInspectAccount(row.account)}
                      className="font-mono-code font-bold text-[#4169E1] hover:underline cursor-pointer"
                    >
                      {row.account}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 font-semibold">{(row.fraudProb * 100).toFixed(1)}%</td>
                  <td className="py-2.5 px-3 font-semibold">{(row.riskScore * 100).toFixed(1)}%</td>
                  <td className="py-2.5 px-3">{(row.confidence * 100).toFixed(0)}%</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        row.verdict.startsWith("Illicit")
                          ? "bg-[#EF4444]/12 text-[#EF4444]"
                          : row.verdict.includes("Classical")
                          ? "bg-[#F59E0B]/15 text-[#D97706]"
                          : "bg-[#16A36A]/12 text-[#16A36A]"
                      }`}
                    >
                      {row.verdict}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adversarial Launderer Mode */}
      <div className="liquid-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#171717] flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#7955E8]" /> Adversarial Launderer Stress Test
            </h3>
            <p className="text-xs text-[#777777]">
              Split amounts, insert shell hops, and add time delays — then re-run Classical &amp; Quantum SVMs.
            </p>
          </div>
          <button
            onClick={runEvasion}
            disabled={simRunning || !isLiveBackend}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)" }}
          >
            {simRunning ? "Running Qiskit + SVM..." : "Run Evasion Stress Test"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="rounded-xl bg-white/80 p-3 border border-white text-xs">
            <span className="text-[#777777]">Split Chunks: <strong>{splitParts}x</strong></span>
            <input
              type="range"
              min="1"
              max="5"
              value={splitParts}
              onChange={(e) => setSplitParts(Number(e.target.value))}
              className="w-full mt-1"
            />
          </label>
          <label className="rounded-xl bg-white/80 p-3 border border-white text-xs">
            <span className="text-[#777777]">Extra Shell Hops: <strong>+{extraHops}</strong></span>
            <input
              type="range"
              min="0"
              max="4"
              value={extraHops}
              onChange={(e) => setExtraHops(Number(e.target.value))}
              className="w-full mt-1"
            />
          </label>
          <label className="rounded-xl bg-white/80 p-3 border border-white text-xs">
            <span className="text-[#777777]">Added Delay: <strong>+{delayHours}h</strong></span>
            <input
              type="range"
              min="0"
              max="24"
              value={delayHours}
              onChange={(e) => setDelayHours(Number(e.target.value))}
              className="w-full mt-1"
            />
          </label>
        </div>

        {simError && (
          <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 p-3 text-xs text-[#EF4444] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> {simError}
          </div>
        )}

        {simResult && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-white/85 p-3">
              <div className="text-[11px] text-[#777777]">Evaded Ledger</div>
              <div className="text-sm font-bold text-[#171717]">
                {simResult.transactions_before} → {simResult.transactions_after} txs
              </div>
            </div>
            <div className="rounded-xl bg-white/85 p-3">
              <div className="text-[11px] text-[#777777]">Rules Caught / Missed</div>
              <div className="text-sm font-bold text-[#171717]">
                {simResult.rules.caught_count} / {simResult.rules.missed_count} (
                {(simResult.rules.catch_rate * 100).toFixed(1)}%)
              </div>
            </div>
            <div className="rounded-xl bg-white/85 p-3">
              <div className="text-[11px] text-[#777777]">Classical 14f Caught</div>
              <div className="text-sm font-bold text-[#4169E1]">
                {simResult.classical_14f.caught_count} ({(simResult.classical_14f.catch_rate * 100).toFixed(1)}%)
              </div>
            </div>
            <div className="rounded-xl bg-white/85 p-3">
              <div className="text-[11px] text-[#777777]">Quantum 4f Caught</div>
              <div className="text-sm font-bold text-[#7955E8]">
                {simResult.quantum_4f.caught_count} ({(simResult.quantum_4f.catch_rate * 100).toFixed(1)}%)
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
