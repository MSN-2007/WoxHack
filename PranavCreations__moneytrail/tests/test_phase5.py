"""Phase 5 tests for Quantum Statevector Fidelity Kernel vs Classical RBF SVM."""

from ml.quantum_compare import run_quantum_vs_classical


def test_quantum_vs_classical_same_samples_and_features():
    report = run_quantum_vs_classical()
    assert len(report["features"]) == 4
    assert report["n_train_samples"] == 400
    assert report["train_balance"] == {"illicit": 200, "benign": 200}
    assert report["quantum_config"]["num_qubits"] == 4
    for key in ("classical_4f", "quantum_4f"):
        m = report[key]
        assert 0.0 <= m["precision"] <= 1.0
        assert 0.0 <= m["recall"] <= 1.0
        assert 0.0 <= m["f1"] <= 1.0
        assert m["tp"] + m["fp"] + m["tn"] + m["fn"] == report["n_test_samples"]
