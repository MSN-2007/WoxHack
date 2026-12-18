"""Phase 3 tests for graph+rule AML pattern detection."""

from pathlib import Path
import pandas as pd
from data.generator import GeneratorConfig, generate_dataset
from ml.graph_rules import run_rule_detection


def test_rule_detection_on_seeded_data():
    tx_df, acct_lbl_df, _ = generate_dataset(GeneratorConfig(seed=42, total_txs=5000))
    res = run_rule_detection(tx_df)

    counts = res["counts_by_pattern"]
    assert counts["loop"] >= 15
    assert counts["fan_in"] >= 12
    assert counts["pass_through"] >= 14

    for alert in res["alerts"]:
        assert isinstance(alert["reason"], str) and len(alert["reason"]) > 20
        assert alert["primary_account"] in alert["accounts"]
        assert len(alert["tx_ids"]) >= 2

    # Ensure innocent payroll, merchant, and family accounts are not falsely flagged
    benign_special = set(
        acct_lbl_df[acct_lbl_df["pattern"].isin(["payroll", "merchant", "family"])]["account"]
    )
    flagged = set(res["flagged_accounts"].keys())
    assert len(benign_special & flagged) == 0


def test_time_ordering_enforced_for_loops():
    # Out-of-order cycle should NOT trigger a time-ordered loop alert
    df = pd.DataFrame(
        [
            {"from": "A", "to": "B", "amount": 5000, "time": "2026-01-01T12:00:00Z"},
            {"from": "B", "to": "C", "amount": 4900, "time": "2026-01-01T11:00:00Z"},
            {"from": "C", "to": "A", "amount": 4850, "time": "2026-01-01T13:00:00Z"},
        ]
    )
    res = run_rule_detection(df)
    assert res["counts_by_pattern"]["loop"] == 0
