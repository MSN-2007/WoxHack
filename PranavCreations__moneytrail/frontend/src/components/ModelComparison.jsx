export default function ModelComparison({ comparison }) {
  if (!comparison) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2>Model Comparison (Classical vs Quantum)</h2>
        </div>
        <p className="subtext">Run analysis to compute Classical and Quantum SVM metrics.</p>
      </div>
    );
  }

  const c14 = comparison.classical_14f;
  const c4 = comparison.classical_4f;
  const q4 = comparison.quantum_4f;
  const qcfg = comparison.quantum_config || {};
  const live = comparison.live_dataset_flags || {};
  const delta = comparison.f1_delta_quantum_minus_classical;

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2>Model Comparison (Classical vs Quantum)</h2>
          <div className="subtext">{comparison.evaluation_note}</div>
        </div>
        <span className={`badge ${delta >= 0 ? "badge-ok" : "badge-medium"}`}>
          4f F1 Delta (Q - C): {delta >= 0 ? `+${delta}` : delta}
        </span>
      </div>

      <div className="model-cards">
        <div className="model-card">
          <h3>Classical RBF SVM (14f)</h3>
          <div className="big">F1 {c14.f1}</div>
          <div className="subtext">
            P {c14.precision} / R {c14.recall} / AUC {c14.roc_auc}
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${c14.f1 * 100}%`, background: "#38bdf8" }} />
          </div>
          {live.classical_14f_flagged !== undefined && (
            <div className="subtext" style={{ marginTop: "4px" }}>
              Live flagged: {live.classical_14f_flagged} accts
            </div>
          )}
        </div>

        <div className="model-card">
          <h3>Classical RBF SVM (4f, 400 bal)</h3>
          <div className="big">F1 {c4.f1}</div>
          <div className="subtext">
            P {c4.precision} / R {c4.recall} / {c4.runtime_sec}s
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${c4.f1 * 100}%`, background: "#22c55e" }} />
          </div>
          {live.classical_4f_flagged !== undefined && (
            <div className="subtext" style={{ marginTop: "4px" }}>
              Live flagged: {live.classical_4f_flagged} accts
            </div>
          )}
        </div>

        <div className="model-card">
          <h3>Quantum Fidelity SVM (4q, 400 bal)</h3>
          <div className="big">F1 {q4.f1}</div>
          <div className="subtext">
            P {q4.precision} / R {q4.recall} / {q4.runtime_sec}s
          </div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${q4.f1 * 100}%`, background: "#a855f7" }} />
          </div>
          {live.quantum_4f_flagged !== undefined && (
            <div className="subtext" style={{ marginTop: "4px" }}>
              Live flagged: {live.quantum_4f_flagged} accts
            </div>
          )}
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Model</th>
              <th>Features / Samples</th>
              <th>Precision</th>
              <th>Recall</th>
              <th>F1</th>
              <th>ROC-AUC</th>
              <th>TP / FP / FN</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Classical RBF SVM</td>
              <td>14 features / full train</td>
              <td>{c14.precision}</td>
              <td>{c14.recall}</td>
              <td><strong>{c14.f1}</strong></td>
              <td>{c14.roc_auc}</td>
              <td>{c14.tp} / {c14.fp} / {c14.fn}</td>
            </tr>
            <tr>
              <td>Classical RBF SVM</td>
              <td>4 scaled / 400 balanced</td>
              <td>{c4.precision}</td>
              <td>{c4.recall}</td>
              <td><strong>{c4.f1}</strong></td>
              <td>{c4.roc_auc}</td>
              <td>{c4.tp} / {c4.fp} / {c4.fn}</td>
            </tr>
            <tr>
              <td>Quantum Statevector SVM</td>
              <td>4 qubits ({qcfg.feature_map}, d={qcfg.circuit_depth}) / 400 bal</td>
              <td>{q4.precision}</td>
              <td>{q4.recall}</td>
              <td><strong>{q4.f1}</strong></td>
              <td>{q4.roc_auc}</td>
              <td>{q4.tp} / {q4.fp} / {q4.fn}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="subtext" style={{ marginTop: "8px" }}>
        4 shared features: {(comparison.features_4f || []).join(", ")}. Quantum kernel evaluated honestly alongside classical SVM on identical scaled data.
      </div>
    </div>
  );
}
