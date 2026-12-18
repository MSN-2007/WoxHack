"""Phase 4: Classical RBF SVM fraud & AML account classifier.

Trains on per-account features from one seeded dataset and evaluates on an
unseen seed generated with different pattern settings.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from data.generator import GeneratorConfig, generate_dataset
from ml.features import FEATURE_COLUMNS, extract_account_features


def build_labeled_features(
    tx_df: pd.DataFrame, acct_labels_df: pd.DataFrame
) -> pd.DataFrame:
    """Merge extracted unlabeled account features with separate ground-truth labels."""
    feats = extract_account_features(tx_df)
    merged = feats.merge(
        acct_labels_df[["account", "is_illicit", "pattern"]],
        on="account",
        how="inner",
    )
    return merged


def train_classical_svm(
    train_df: pd.DataFrame,
    feature_cols: list[str] | None = None,
    c_val: float = 2.0,
) -> Pipeline:
    """Fit StandardScaler + RBF SVM on account features."""
    cols = feature_cols or FEATURE_COLUMNS
    X = train_df[cols].to_numpy(dtype=float)
    y = train_df["is_illicit"].to_numpy(dtype=int)
    model = Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "svm",
                SVC(
                    kernel="rbf",
                    C=c_val,
                    gamma="scale",
                    class_weight="balanced",
                    random_state=42,
                ),
            ),
        ]
    )
    model.fit(X, y)
    return model


def evaluate_classifier(
    model: Pipeline,
    test_df: pd.DataFrame,
    feature_cols: list[str] | None = None,
) -> dict:
    """Evaluate fitted classifier and return precision, recall, F1, ROC-AUC, and counts."""
    cols = feature_cols or FEATURE_COLUMNS
    X_test = test_df[cols].to_numpy(dtype=float)
    y_true = test_df["is_illicit"].to_numpy(dtype=int)
    y_pred = model.predict(X_test)
    y_score = model.decision_function(X_test)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "n_test_accounts": int(len(y_true)),
        "n_illicit": int(y_true.sum()),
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


def run_phase4_benchmark() -> dict:
    """Train on seed=42 and test on unseen seed=1337 with different pattern settings."""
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

    model = train_classical_svm(train_feat_df, FEATURE_COLUMNS)
    metrics = evaluate_classifier(model, test_feat_df, FEATURE_COLUMNS)

    # Also report per-pattern recall on unseen test set
    test_preds = model.predict(test_feat_df[FEATURE_COLUMNS].to_numpy(dtype=float))
    test_feat_df = test_feat_df.copy()
    test_feat_df["pred"] = test_preds
    pattern_recall = {}
    for pat in ("loop", "fan_in", "pass_through"):
        sub = test_feat_df[test_feat_df["pattern"] == pat]
        if len(sub) > 0:
            pattern_recall[pat] = round(float(sub["pred"].mean()), 4)

    return {
        "train_seed": train_cfg.seed,
        "test_seed": test_cfg.seed,
        "n_features": len(FEATURE_COLUMNS),
        "metrics": metrics,
        "illicit_pattern_recall": pattern_recall,
    }


if __name__ == "__main__":
    res = run_phase4_benchmark()
    print("Phase 4 Classical RBF SVM:", res)
