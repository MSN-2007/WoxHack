import { useState } from "react";
import { apiFetchJson } from "../api";

export default function StandoutPanel({
  freezePlan,
  freezeHighlightActive,
  onComputeFreeze,
  onToggleFreezeHighlight,
  onSelectAccount,
}) {
  const [splitParts, setSplitParts] = useState(2);
  const [extraHops, setExtraHops] = useState(1);
  const [delayHours, setDelayHours] = useState(4);
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState("");

  const runSimulation = async () => {
    setSimRunning(true);
    setSimError("");
    try {
      const data = await apiFetchJson("/api/simulate/launderer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          split_parts: Number(splitParts),
          extra_hops: Number(extraHops),
          delay_hours: Number(delayHours),
          run_quantum: true,
        }),
      });
      setSimResult(data);
    } catch (err) {
      setSimError(err.message);
    } finally {
      setSimRunning(false);
    }
  };

  return (
    <section className="bottom-grid" style={{ marginTop: "14px" }}>
      {/* 7a: Launderer Mode */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>7a. Launderer Mode (Adversarial Stress Test)</h2>
            <div className="subtext">
              Split amounts, insert shell hops, and add time delays — then re-run detectors &amp; SVMs
            </div>
          </div>
          <button className="btn btn-primary" disabled={simRunning} onClick={runSimulation}>
            {simRunning ? "Simulating..." : "Run Evasion"}
          </button>
        </div>

        <div className="kv-grid">
          <label className="kv-item">
            <span>Split Parts (1–5)</span>
            <input
              type="range"
              min="1"
              max="5"
              value={splitParts}
              onChange={(e) => setSplitParts(Number(e.target.value))}
              style={{ width: "100%" }}
            />
            <strong>{splitParts}x chunks</strong>
          </label>
          <label className="kv-item">
            <span>Extra Shell Hops (0–4)</span>
            <input
              type="range"
              min="0"
              max="4"
              value={extraHops}
              onChange={(e) => setExtraHops(Number(e.target.value))}
              style={{ width: "100%" }}
            />
            <strong>+{extraHops} hops</strong>
          </label>
          <label className="kv-item">
            <span>Added Delay (0–24h)</span>
            <input
              type="range"
              min="0"
              max="24"
              step="1"
              value={delayHours}
              onChange={(e) => setDelayHours(Number(e.target.value))}
              style={{ width: "100%" }}
            />
            <strong>+{delayHours}h</strong>
          </label>
        </div>

        {simError && <div className="error-banner">{simError}</div>}

        {!simResult ? (
          <div className="subtext">
            Adjust evasion tactics above and click <strong>Run Evasion</strong> to see what is caught vs missed.
          </div>
        ) : (
          <>
            <div className="kv-grid">
              <div className="kv-item">
                <span>Txs After Evasion</span>
                <strong>
                  {simResult.transactions_before} → {simResult.transactions_after} (+{simResult.shell_accounts_added} shells)
                </strong>
              </div>
              <div className="kv-item">
                <span>Rules Caught / Missed</span>
                <strong>
                  {simResult.rules.caught_count} / {simResult.rules.missed_count} ({(simResult.rules.catch_rate * 100).toFixed(1)}%)
                </strong>
              </div>
              <div className="kv-item">
                <span>Classical 14f Caught</span>
                <strong>
                  {simResult.classical_14f.caught_count} / {simResult.baseline_flagged_accounts} ({(simResult.classical_14f.catch_rate * 100).toFixed(1)}%)
                </strong>
              </div>
              <div className="kv-item">
                <span>Quantum 4f Caught</span>
                <strong>
                  {simResult.quantum_4f.caught_count} / {simResult.baseline_flagged_accounts} ({(simResult.quantum_4f.catch_rate * 100).toFixed(1)}%)
                </strong>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pattern</th>
                    <th>Baseline Alerts</th>
                    <th>Evaded Alerts</th>
                    <th>Primary Caught</th>
                    <th>Primary Missed</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(simResult.by_pattern || {}).map(([pat, info]) => (
                    <tr key={pat}>
                      <td><span className={`badge badge-${pat}`}>{pat.replace("_", " ")}</span></td>
                      <td>{info.baseline_alerts}</td>
                      <td>{info.evaded_alerts}</td>
                      <td style={{ color: "#6ee7b7" }}>{info.primary_caught_after_evasion}</td>
                      <td style={{ color: "#fca5a5" }}>{info.primary_missed_after_evasion}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {simResult.rules.sample_missed?.length > 0 && (
              <div className="subtext" style={{ marginTop: "8px" }}>
                Sample missed by rules: {simResult.rules.sample_missed.join(", ")}
              </div>
            )}
          </>
        )}
      </div>

      {/* 7b: Minimum-Harm Freeze */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>7b. Minimum-Harm Account Freeze</h2>
            <div className="subtext">
              Smallest set of accounts to hold that disrupts 100% of detected laundering loops
            </div>
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <button className="btn" onClick={onComputeFreeze}>
              Refresh Plan
            </button>
            <button
              className={`btn ${freezeHighlightActive ? "btn-accent" : ""}`}
              disabled={!freezePlan || freezePlan.accounts_to_freeze_count === 0}
              onClick={onToggleFreezeHighlight}
            >
              {freezeHighlightActive ? "Clear Graph Highlight" : "Highlight Freeze Set"}
            </button>
          </div>
        </div>

        {!freezePlan ? (
          <div className="subtext">Run analysis to compute the minimum-harm freeze plan.</div>
        ) : (
          <>
            <div className="kv-grid">
              <div className="kv-item">
                <span>Detected Loops</span>
                <strong>{freezePlan.total_loops}</strong>
              </div>
              <div className="kv-item">
                <span>Loops Broken</span>
                <strong style={{ color: "#6ee7b7" }}>
                  {freezePlan.loops_broken} / {freezePlan.total_loops}
                </strong>
              </div>
              <div className="kv-item">
                <span>Min Accounts to Hold</span>
                <strong>
                  {freezePlan.accounts_to_freeze_count} of {freezePlan.total_loop_accounts}
                </strong>
              </div>
              <div className="kv-item">
                <span>Collateral Reduction</span>
                <strong>{freezePlan.harm_reduction_pct}% fewer holds</strong>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Loops Broken</th>
                    <th>Total Txs</th>
                    <th>Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {(freezePlan.freeze_accounts || []).map((f) => (
                    <tr
                      key={f.account}
                      style={{ cursor: "pointer" }}
                      onClick={() => onSelectAccount && onSelectAccount(f.account)}
                    >
                      <td><strong>{f.account}</strong></td>
                      <td>{f.loops_broken.join(", ")}</td>
                      <td>{f.total_tx_count}</td>
                      <td>{(f.risk_score * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
