"""Phase 5: Quantum Statevector Fidelity Kernel SVM vs Classical RBF SVM.

Trains both classifiers on the exact same 400 balanced training samples
(200 illicit, 200 benign) and the exact same 4 scaled features, then evaluates
both honestly on the unseen seed=1337 dataset.
"""

from __future__ import annotations

import time
import numpy as np
import pandas as pd
from qiskit.circuit.library import zz_feature_map
from qiskit_machine_learning.kernels import FidelityStatevectorKernel
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.preprocessing import MinMaxScaler
from sklearn.svm import SVC

from data.generator import GeneratorConfig, generate_dataset
from ml.classical import build_labeled_features
from ml.features import QUANTUM_FEATURE_COLUMNS


def sample_balanced_accounts(
    df: pd.DataFrame, n_per_class: int = 200, seed: int = 42
) -> pd.DataFrame:
    """Select a balanced sample of n_per_class illicit and n_per_class benign accounts."""
    pos = df[df["is_illicit"] == 1]
    neg = df[df["is_illicit"] == 0]
    k_pos = min(n_per_class, len(pos))
    k_neg = min(n_per_class, len(neg))
    pos_sample = pos.sample(n=k_pos, random_state=seed)
    neg_sample = neg.sample(n=k_neg, random_state=seed)
    balanced = pd.concat([pos_sample, neg_sample], ignore_index=True)
    return balanced.sample(frac=1.0, random_state=seed).reset_index(drop=True)


def _compute_metrics(
    y_true: np.ndarray, y_pred: np.ndarray, y_score: np.ndarray
) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_score)), 4),
        "tp": int(tp),
        "fp": int(fp),
        "tn": int(tn),
        "fn": int(fn),
    }


def run_quantum_vs_classical(
    train_feat_df: pd.DataFrame | None = None,
    test_feat_df: pd.DataFrame | None = None,
    n_per_class: int = 200,
    reps: int = 2,
    entanglement: str = "linear",
    seed: int = 42,
) -> dict:
    """Run Quantum Statevector Fidelity Kernel SVM and Classical RBF SVM side-by-side."""
    if train_feat_df is None or test_feat_df is None:
        train_cfg = GeneratorConfig(seed=42, total_txs=5000)
        test_cfg = GeneratorConfig(
            seed=1337,
            total_txs=5200,
            n_accounts=680,
            n_loops=14,
            loop_min_len=3,
            loop_max_len=5,
            loop_step_minutes_max=220,
            n_fan_in=12,
            fan_in_min_senders=5,
            fan_in_max_senders=9,
            fan_in_window_hours=10,
            n_pass_through=14,
            pass_through_delay_minutes_max=120,
            n_employers=5,
            n_merchants=16,
            n_family_groups=15,
        )
        tx_train, lbl_train, _ = generate_dataset(train_cfg)
        tx_test, lbl_test, _ = generate_dataset(test_cfg)
        train_feat_df = build_labeled_features(tx_train, lbl_train)
        test_feat_df = build_labeled_features(tx_test, lbl_test)

    train_bal = sample_balanced_accounts(train_feat_df, n_per_class=n_per_class, seed=seed)

    # Scale the 4 features to [0, pi] for angle encoding; use exact same scaled arrays for both SVMs
    scaler = MinMaxScaler(feature_range=(0.0, np.pi))
    X_train = scaler.fit_transform(train_bal[QUANTUM_FEATURE_COLUMNS].to_numpy(dtype=float))
    y_train = train_bal["is_illicit"].to_numpy(dtype=int)

    X_test = np.clip(
        scaler.transform(test_feat_df[QUANTUM_FEATURE_COLUMNS].to_numpy(dtype=float)),
        0.0,
        np.pi,
    )
    y_test = test_feat_df["is_illicit"].to_numpy(dtype=int)

    # 1) Classical RBF SVM on the exact same 4 scaled features & 400 balanced samples
    t0 = time.perf_counter()
    clf_classical = SVC(kernel="rbf", C=2.0, gamma="scale", random_state=seed)
    clf_classical.fit(X_train, y_train)
    c_pred = clf_classical.predict(X_test)
    c_score = clf_classical.decision_function(X_test)
    c_time = round(time.perf_counter() - t0, 3)
    c_metrics = _compute_metrics(y_test, c_pred, c_score)
    c_metrics["runtime_sec"] = c_time

    # 2) Quantum Statevector Fidelity Kernel + SVM on the exact same 4 scaled features & samples
    t1 = time.perf_counter()
    feature_map = zz_feature_map(
        feature_dimension=len(QUANTUM_FEATURE_COLUMNS),
        reps=reps,
        entanglement=entanglement,
    )
    qkernel = FidelityStatevectorKernel(feature_map=feature_map)
    K_train = qkernel.evaluate(x_vec=X_train)
    clf_quantum = SVC(kernel="precomputed", C=2.0, random_state=seed)
    clf_quantum.fit(K_train, y_train)

    K_test = qkernel.evaluate(x_vec=X_test, y_vec=X_train)
    q_pred = clf_quantum.predict(K_test)
    q_score = clf_quantum.decision_function(K_test)
    q_time = round(time.perf_counter() - t1, 3)
    q_metrics = _compute_metrics(y_test, q_pred, q_score)
    q_metrics["runtime_sec"] = q_time

    return {
        "features": list(QUANTUM_FEATURE_COLUMNS),
        "n_train_samples": int(len(train_bal)),
        "train_balance": {
            "illicit": int((y_train == 1).sum()),
            "benign": int((y_train == 0).sum()),
        },
        "n_test_samples": int(len(test_feat_df)),
        "test_illicit": int((y_test == 1).sum()),
        "quantum_config": {
            "kernel": "FidelityStatevectorKernel",
            "feature_map": "zz_feature_map",
            "num_qubits": feature_map.num_qubits,
            "reps": reps,
            "entanglement": entanglement,
            "circuit_depth": int(feature_map.decompose().depth()),
        },
        "classical_4f": c_metrics,
        "quantum_4f": q_metrics,
        "f1_delta_quantum_minus_classical": round(q_metrics["f1"] - c_metrics["f1"], 4),
    }


if __name__ == "__main__":
    report = run_quantum_vs_classical()
    print("Phase 5 Quantum vs Classical (4 features, 400 balanced samples):")
    print(report)
