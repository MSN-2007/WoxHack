"""Phase 2 tests for seeded synthetic transaction generator."""

from pathlib import Path
import pandas as pd
from data.generator import GeneratorConfig, generate_dataset, save_dataset


def test_generator_structure_and_patterns(tmp_path: Path):
    summary = save_dataset(tmp_path, GeneratorConfig(seed=42, total_txs=5000))
    assert summary["n_transactions"] == 5000
    assert summary["n_illicit_accounts"] >= 200

    tx_df = pd.read_csv(summary["transactions_path"])
    acct_df = pd.read_csv(summary["account_labels_path"])
    tx_lbl_df = pd.read_csv(summary["tx_labels_path"])

    assert list(tx_df.columns) == ["tx_id", "from", "to", "amount", "time"]
    assert "is_illicit" not in tx_df.columns
    assert len(tx_df) == len(tx_lbl_df) == 5000
    assert (tx_df["from"] != tx_df["to"]).all()
    assert (tx_df["amount"] > 0).all()

    patterns = set(tx_lbl_df["pattern"].unique())
    assert {"loop", "fan_in", "pass_through", "payroll", "merchant", "family", "normal"}.issubset(patterns)
    assert acct_df["is_illicit"].isin([0, 1]).all()


def test_generator_seed_determinism():
    tx1, a1, _ = generate_dataset(GeneratorConfig(seed=7))
    tx2, a2, _ = generate_dataset(GeneratorConfig(seed=7))
    tx3, _, _ = generate_dataset(GeneratorConfig(seed=99))
    assert tx1.equals(tx2)
    assert a1.equals(a2)
    assert not tx1.equals(tx3)
