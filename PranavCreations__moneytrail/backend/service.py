"""Core analysis, SQLite persistence, and cached ML/Quantum model service."""

from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sqlite3
import threading
import numpy as np
import pandas as pd
from qiskit.circuit.library import zz_feature_map
from qiskit_machine_learning.kernels import FidelityStatevectorKernel
from sklearn.preprocessing import MinMaxScaler
from sklearn.svm import SVC

from data.generator import GeneratorConfig, generate_dataset
from ml.classical import build_labeled_features, evaluate_classifier, train_classical_svm
from ml.features import FEATURE_COLUMNS, QUANTUM_FEATURE_COLUMNS, extract_account_features
from ml.graph_rules import normalize_transactions, run_rule_detection
from ml.quantum_compare import _compute_metrics, sample_balanced_accounts

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = (
    Path("/tmp/moneytrail.db")
    if os.environ.get("VERCEL")
    else (BASE_DIR / "data" / "moneytrail.db")
)
DEFAULT_TX_PATH = BASE_DIR / "data" / "transactions.csv"
DEFAULT_ACCT_LABELS_PATH = BASE_DIR / "data" / "labels_accounts.csv"


def get_conn(db_path: Path = DB_PATH) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    """Create SQLite tables for transactions, alerts, account scores, and runs."""
    with get_conn(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS app_meta (
                key TEXT PRIMARY KEY,
                value TEXT
            );
            CREATE TABLE IF NOT EXISTS transactions (
                tx_id TEXT PRIMARY KEY,
                from_acct TEXT NOT NULL,
                to_acct TEXT NOT NULL,
                amount REAL NOT NULL,
                time TEXT NOT NULL,
                ts REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS alerts (
                alert_id TEXT PRIMARY KEY,
                pattern TEXT NOT NULL,
                severity TEXT NOT NULL,
                primary_account TEXT NOT NULL,
                accounts_json TEXT NOT NULL,
                tx_ids_json TEXT NOT NULL,
                total_amount REAL NOT NULL,
                reason TEXT NOT NULL,
                metadata_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS account_scores (
                account TEXT PRIMARY KEY,
                is_flagged_rule INTEGER NOT NULL,
                patterns_json TEXT NOT NULL,
                reasons_json TEXT NOT NULL,
                classical_14f_pred INTEGER NOT NULL,
                classical_14f_score REAL NOT NULL,
                classical_4f_pred INTEGER NOT NULL,
                quantum_4f_pred INTEGER NOT NULL,
                quantum_4f_score REAL NOT NULL,
                risk_score REAL NOT NULL,
                features_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS analysis_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_name TEXT NOT NULL,
                n_transactions INTEGER NOT NULL,
                n_accounts INTEGER NOT NULL,
                summary_json TEXT NOT NULL,
                model_comparison_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS account_dispositions (
                account TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                note TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.commit()


class ModelBundle:
    """Lazy-initialized, thread-safe bundle holding fitted Classical & Quantum SVMs."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._ready = False
        self.classical_14f = None
        self.scaler_4f: MinMaxScaler | None = None
        self.classical_4f: SVC | None = None
        self.quantum_kernel: FidelityStatevectorKernel | None = None
        self.quantum_4f: SVC | None = None
        self.X_train_4f: np.ndarray | None = None
        self.benchmark_report: dict | None = None

    def ensure_ready(self) -> None:
        if self._ready:
            return
        with self._lock:
            if self._ready:
                return
            if DEFAULT_TX_PATH.exists() and DEFAULT_ACCT_LABELS_PATH.exists():
                tx_train = pd.read_csv(DEFAULT_TX_PATH)
                lbl_train = pd.read_csv(DEFAULT_ACCT_LABELS_PATH)
            else:
                tx_train, lbl_train, _ = generate_dataset(GeneratorConfig(seed=42, total_txs=5000))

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
            tx_test, lbl_test, _ = generate_dataset(test_cfg)

            train_feat = build_labeled_features(tx_train, lbl_train)
            test_feat = build_labeled_features(tx_test, lbl_test)

            # 1) 14-feature Classical RBF SVM
            self.classical_14f = train_classical_svm(train_feat, FEATURE_COLUMNS)
            m_14f = evaluate_classifier(self.classical_14f, test_feat, FEATURE_COLUMNS)

            # 2) 4-feature balanced training (400 samples) for Classical vs Quantum
            train_bal = sample_balanced_accounts(train_feat, n_per_class=200, seed=42)
            self.scaler_4f = MinMaxScaler(feature_range=(0.0, np.pi))
            self.X_train_4f = self.scaler_4f.fit_transform(
                train_bal[QUANTUM_FEATURE_COLUMNS].to_numpy(dtype=float)
            )
            y_train_4f = train_bal["is_illicit"].to_numpy(dtype=int)

            X_test_4f = np.clip(
                self.scaler_4f.transform(
                    test_feat[QUANTUM_FEATURE_COLUMNS].to_numpy(dtype=float)
                ),
                0.0,
                np.pi,
            )
            y_test_4f = test_feat["is_illicit"].to_numpy(dtype=int)

            import time

            t0 = time.perf_counter()
            self.classical_4f = SVC(kernel="rbf", C=2.0, gamma="scale", random_state=42)
            self.classical_4f.fit(self.X_train_4f, y_train_4f)
            c4_pred = self.classical_4f.predict(X_test_4f)
            c4_score = self.classical_4f.decision_function(X_test_4f)
            c4_time = round(time.perf_counter() - t0, 3)
            m_c4 = _compute_metrics(y_test_4f, c4_pred, c4_score)
            m_c4["runtime_sec"] = c4_time

            t1 = time.perf_counter()
            fmap = zz_feature_map(
                feature_dimension=len(QUANTUM_FEATURE_COLUMNS),
                reps=2,
                entanglement="linear",
            )
            self.quantum_kernel = FidelityStatevectorKernel(feature_map=fmap)
            K_train = self.quantum_kernel.evaluate(x_vec=self.X_train_4f)
            self.quantum_4f = SVC(kernel="precomputed", C=2.0, random_state=42)
            self.quantum_4f.fit(K_train, y_train_4f)
            K_test = self.quantum_kernel.evaluate(x_vec=X_test_4f, y_vec=self.X_train_4f)
            q4_pred = self.quantum_4f.predict(K_test)
            q4_score = self.quantum_4f.decision_function(K_test)
            q4_time = round(time.perf_counter() - t1, 3)
            m_q4 = _compute_metrics(y_test_4f, q4_pred, q4_score)
            m_q4["runtime_sec"] = q4_time

            self.benchmark_report = {
                "evaluation_note": "Trained on seed=42, tested on unseen seed=1337 (680 accounts, 196 illicit).",
                "features_4f": list(QUANTUM_FEATURE_COLUMNS),
                "n_train_4f_balanced": int(len(train_bal)),
                "quantum_config": {
                    "kernel": "FidelityStatevectorKernel",
                    "feature_map": "zz_feature_map",
                    "num_qubits": fmap.num_qubits,
                    "reps": 2,
                    "entanglement": "linear",
                    "circuit_depth": int(fmap.decompose().depth()),
                },
                "classical_14f": m_14f,
                "classical_4f": m_c4,
                "quantum_4f": m_q4,
                "f1_delta_quantum_minus_classical": round(m_q4["f1"] - m_c4["f1"], 4),
            }
            self._ready = True


MODEL_BUNDLE = ModelBundle()


def store_transactions(
    raw_df: pd.DataFrame, dataset_name: str = "uploaded.csv", db_path: Path = DB_PATH
) -> dict:
    """Validate, normalize, and persist transactions into SQLite."""
    init_db(db_path)
    tx_df = normalize_transactions(raw_df)
    if len(tx_df) == 0:
        raise ValueError("Transaction dataset is empty.")
    if (tx_df["amount"] <= 0).any():
        raise ValueError("All transaction amounts must be positive (> 0).")
    if tx_df[["from", "to"]].isna().any().any():
        raise ValueError("Transaction 'from' and 'to' accounts cannot be empty.")

    rows = [
        (
            str(tx_id),
            str(src),
            str(dst),
            float(amt),
            str(t_str),
            float(ts),
        )
        for tx_id, src, dst, amt, t_str, ts in zip(
            tx_df["tx_id"],
            tx_df["from"],
            tx_df["to"],
            tx_df["amount"],
            tx_df["time"],
            tx_df["ts"],
        )
    ]
    with get_conn(db_path) as conn:
        conn.execute("DELETE FROM transactions")
        conn.execute("DELETE FROM alerts")
        conn.execute("DELETE FROM account_scores")
        conn.execute("DELETE FROM account_dispositions")
        conn.executemany(
            "INSERT INTO transactions (tx_id, from_acct, to_acct, amount, time, ts) VALUES (?, ?, ?, ?, ?, ?)",
            rows,
        )
        conn.execute(
            "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('dataset_name', ?)",
            (dataset_name,),
        )
        conn.commit()

    accounts = sorted(set(tx_df["from"].astype(str)) | set(tx_df["to"].astype(str)))
    return {
        "dataset_name": dataset_name,
        "n_transactions": int(len(tx_df)),
        "n_accounts": int(len(accounts)),
    }


def load_transactions_df(db_path: Path = DB_PATH) -> tuple[pd.DataFrame, str]:
    """Load current transactions from SQLite, falling back to seeded demo if empty."""
    init_db(db_path)
    with get_conn(db_path) as conn:
        rows = conn.execute(
            "SELECT tx_id, from_acct AS 'from', to_acct AS 'to', amount, time, ts FROM transactions ORDER BY ts ASC"
        ).fetchall()
        meta = conn.execute(
            "SELECT value FROM app_meta WHERE key = 'dataset_name'"
        ).fetchone()

    if not rows:
        if DEFAULT_TX_PATH.exists():
            df = pd.read_csv(DEFAULT_TX_PATH)
        else:
            df, _, _ = generate_dataset(GeneratorConfig(seed=42, total_txs=5000))
        store_transactions(df, dataset_name="seeded_demo_seed42.csv", db_path=db_path)
        return normalize_transactions(df), "seeded_demo_seed42.csv"

    df = pd.DataFrame([dict(r) for r in rows])
    name = meta["value"] if meta else "active_dataset.csv"
    return df, name


_COLD_START_LOCK = threading.Lock()


def ensure_analyzed_if_empty(db_path: Path = DB_PATH) -> None:
    """On cold serverless instances with empty SQLite, seed and analyze demo data automatically."""
    init_db(db_path)
    with get_conn(db_path) as conn:
        run_count = conn.execute("SELECT COUNT(*) FROM analysis_runs").fetchone()[0]
    if run_count > 0:
        return
    with _COLD_START_LOCK:
        with get_conn(db_path) as conn:
            run_count = conn.execute("SELECT COUNT(*) FROM analysis_runs").fetchone()[0]
        if run_count == 0:
            run_full_analysis(db_path=db_path, run_quantum_scoring=True)


def run_full_analysis(
    db_path: Path = DB_PATH,
    run_quantum_scoring: bool = True,
) -> dict:
    """Run graph+rule detection and Classical + Quantum SVM scoring on active transactions."""
    tx_df, dataset_name = load_transactions_df(db_path)
    rule_res = run_rule_detection(tx_df)
    feat_df = extract_account_features(tx_df)

    MODEL_BUNDLE.ensure_ready()
    X_14 = feat_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    c14_pred = MODEL_BUNDLE.classical_14f.predict(X_14)
    c14_score = MODEL_BUNDLE.classical_14f.decision_function(X_14)

    X_4 = np.clip(
        MODEL_BUNDLE.scaler_4f.transform(
            feat_df[QUANTUM_FEATURE_COLUMNS].to_numpy(dtype=float)
        ),
        0.0,
        np.pi,
    )
    c4_pred = MODEL_BUNDLE.classical_4f.predict(X_4)

    if run_quantum_scoring:
        K_live = MODEL_BUNDLE.quantum_kernel.evaluate(
            x_vec=X_4, y_vec=MODEL_BUNDLE.X_train_4f
        )
        q4_pred = MODEL_BUNDLE.quantum_4f.predict(K_live)
        q4_score = MODEL_BUNDLE.quantum_4f.decision_function(K_live)
    else:
        q4_pred = np.zeros(len(feat_df), dtype=int)
        q4_score = np.zeros(len(feat_df), dtype=float)

    flagged_map = rule_res["flagged_accounts"]
    acct_rows = []
    for idx, row in feat_df.iterrows():
        acct = str(row["account"])
        flag_info = flagged_map.get(acct)
        is_rule = 1 if flag_info else 0
        patterns = list(flag_info["patterns"]) if flag_info else []
        reasons = list(flag_info["reasons"]) if flag_info else []

        c14_p = int(c14_pred[idx])
        c14_s = float(c14_score[idx])
        c4_p = int(c4_pred[idx])
        q4_p = int(q4_pred[idx])
        q4_s = float(q4_score[idx])

        if c14_p == 1 and not is_rule:
            reasons.append(
                f"Classical RBF SVM flagged anomalous behavioral/graph profile (margin={c14_s:+.2f})."
            )
        if q4_p == 1 and not is_rule:
            reasons.append(
                f"Quantum Fidelity Kernel SVM flagged 4-feature statevector similarity (margin={q4_s:+.2f})."
            )
        if not reasons:
            reasons.append("No suspicious rule triggers or ML anomaly signals detected.")

        # Normalized 0..1 composite risk score
        c14_prob = 1.0 / (1.0 + float(np.exp(-c14_s)))
        q4_prob = 1.0 / (1.0 + float(np.exp(-q4_s))) if run_quantum_scoring else 0.0
        risk = min(1.0, max(0.0, 0.5 * is_rule + 0.35 * c14_prob + 0.15 * q4_prob))

        feats_dict = {col: round(float(row[col]), 4) for col in FEATURE_COLUMNS}
        acct_rows.append(
            (
                acct,
                is_rule,
                json.dumps(patterns),
                json.dumps(reasons),
                c14_p,
                round(c14_s, 4),
                c4_p,
                q4_p,
                round(q4_s, 4),
                round(risk, 4),
                json.dumps(feats_dict),
            )
        )

    alert_rows = [
        (
            a["alert_id"],
            a["pattern"],
            a["severity"],
            a["primary_account"],
            json.dumps(a["accounts"]),
            json.dumps(a["tx_ids"]),
            float(a["total_amount"]),
            a["reason"],
            json.dumps(a["metadata"]),
        )
        for a in rule_res["alerts"]
    ]

    model_comparison = dict(MODEL_BUNDLE.benchmark_report)
    model_comparison["live_dataset_flags"] = {
        "rule_flagged_accounts": int(len(flagged_map)),
        "classical_14f_flagged": int(c14_pred.sum()),
        "classical_4f_flagged": int(c4_pred.sum()),
        "quantum_4f_flagged": int(q4_pred.sum()),
        "total_accounts": int(len(feat_df)),
    }

    alert_tx_set = {tid for a in rule_res["alerts"] for tid in a["tx_ids"]}
    total_volume = float(tx_df["amount"].sum())
    flagged_volume = float(tx_df[tx_df["tx_id"].isin(alert_tx_set)]["amount"].sum())
    high_sev_count = sum(1 for a in rule_res["alerts"] if a["severity"] == "high")

    summary = {
        "dataset_name": dataset_name,
        "n_transactions": int(len(tx_df)),
        "n_accounts": int(len(feat_df)),
        "total_volume": round(total_volume, 2),
        "flagged_volume": round(flagged_volume, 2),
        "alert_count": int(len(alert_rows)),
        "high_severity_alerts": int(high_sev_count),
        "counts_by_pattern": rule_res["counts_by_pattern"],
        "flagged_accounts_count": int(len(flagged_map)),
        "ml_flagged_accounts_count": int(c14_pred.sum()),
    }

    with get_conn(db_path) as conn:
        conn.execute("DELETE FROM alerts")
        conn.executemany(
            """
            INSERT INTO alerts
            (alert_id, pattern, severity, primary_account, accounts_json, tx_ids_json, total_amount, reason, metadata_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            alert_rows,
        )
        conn.execute("DELETE FROM account_scores")
        conn.executemany(
            """
            INSERT INTO account_scores
            (account, is_flagged_rule, patterns_json, reasons_json, classical_14f_pred, classical_14f_score, classical_4f_pred, quantum_4f_pred, quantum_4f_score, risk_score, features_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            acct_rows,
        )
        conn.execute(
            """
            INSERT INTO analysis_runs
            (dataset_name, n_transactions, n_accounts, summary_json, model_comparison_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                dataset_name,
                summary["n_transactions"],
                summary["n_accounts"],
                json.dumps(summary),
                json.dumps(model_comparison),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()

    return {"summary": summary, "model_comparison": model_comparison}
