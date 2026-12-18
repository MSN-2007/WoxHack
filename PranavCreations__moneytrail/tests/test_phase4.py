"""Phase 4 tests for per-account features and classical RBF SVM generalization."""

from ml.classical import run_phase4_benchmark


def test_classical_rbf_svm_unseen_seed():
    res = run_phase4_benchmark()
    m = res["metrics"]
    assert res["train_seed"] != res["test_seed"]
    assert m["precision"] >= 0.85
    assert m["recall"] >= 0.80
    assert m["f1"] >= 0.82
