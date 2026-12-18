"""Tiny quantum kernel smoke test verifying Qiskit + qiskit-machine-learning."""

import time
import numpy as np
from sklearn.metrics import accuracy_score
from sklearn.svm import SVC
from qiskit.circuit.library import zz_feature_map
from qiskit_machine_learning.kernels import FidelityStatevectorKernel


def run_smoke_test() -> dict:
    t0 = time.perf_counter()
    X_train = np.array(
        [
            [0.10, 0.15, 0.20, 0.10],
            [0.20, 0.25, 0.15, 0.20],
            [0.15, 0.10, 0.25, 0.15],
            [0.85, 0.90, 0.80, 0.85],
            [0.90, 0.80, 0.90, 0.95],
            [0.80, 0.85, 0.88, 0.82],
        ]
    )
    y_train = np.array([0, 0, 0, 1, 1, 1])

    feature_map = zz_feature_map(feature_dimension=4, reps=1, entanglement="linear")
    qkernel = FidelityStatevectorKernel(feature_map=feature_map)

    k_matrix = qkernel.evaluate(x_vec=X_train)
    clf = SVC(kernel="precomputed")
    clf.fit(k_matrix, y_train)
    preds = clf.predict(k_matrix)
    acc = float(accuracy_score(y_train, preds))
    elapsed = round(time.perf_counter() - t0, 3)

    return {
        "kernel_shape": k_matrix.shape,
        "diag_mean": round(float(np.mean(np.diag(k_matrix))), 4),
        "train_accuracy": acc,
        "elapsed_sec": elapsed,
    }


if __name__ == "__main__":
    result = run_smoke_test()
    print("Quantum kernel smoke test:", result)
