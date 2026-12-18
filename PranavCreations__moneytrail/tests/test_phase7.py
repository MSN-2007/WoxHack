"""Phase 7 tests: 7a Launderer mode evasion + 7b Minimum-harm freeze."""

from fastapi.testclient import TestClient
from backend.main import app
from backend.service import MODEL_BUNDLE
from data.generator import GeneratorConfig, generate_dataset
from ml.graph_rules import run_rule_detection
from ml.standout import compute_minimum_harm_freeze, simulate_launderer_evasion


def test_minimum_harm_freeze_breaks_all_loops():
    tx_df, _, _ = generate_dataset(GeneratorConfig(seed=42, total_txs=5000))
    rules = run_rule_detection(tx_df)
    plan = compute_minimum_harm_freeze(rules["alerts"], tx_df)
    assert plan["total_loops"] >= 15
    assert plan["loops_broken"] == plan["total_loops"]
    assert 0 < plan["accounts_to_freeze_count"] < plan["total_loop_accounts"]

    # Overlapping loops sharing a hub should require only 1 frozen account
    overlapping_alerts = [
        {"alert_id": "L1", "pattern": "loop", "accounts": ["HUB", "A1", "A2"], "tx_ids": ["T1", "T2", "T3"]},
        {"alert_id": "L2", "pattern": "loop", "accounts": ["HUB", "B1", "B2"], "tx_ids": ["T4", "T5", "T6"]},
        {"alert_id": "L3", "pattern": "loop", "accounts": ["HUB", "C1", "C2"], "tx_ids": ["T7", "T8", "T9"]},
    ]
    plan_overlap = compute_minimum_harm_freeze(overlapping_alerts, tx_df.head(10))
    assert plan_overlap["accounts_to_freeze_count"] == 1
    assert plan_overlap["freeze_accounts"][0]["account"] == "HUB"


def test_launderer_mode_evasion_metrics():
    tx_df, _, _ = generate_dataset(GeneratorConfig(seed=42, total_txs=5000))
    sim = simulate_launderer_evasion(
        tx_df,
        MODEL_BUNDLE,
        split_parts=2,
        extra_hops=1,
        delay_hours=6.0,
        run_quantum=False,
    )
    assert sim["transactions_after"] > sim["transactions_before"]
    assert sim["shell_accounts_added"] > 0
    assert sim["rules"]["caught_count"] + sim["rules"]["missed_count"] == sim["baseline_flagged_accounts"]
    assert sim["rules"]["missed_count"] > 0


def test_phase7_endpoints():
    with TestClient(app) as client:
        client.post("/demo/load?seed=42")
        client.post("/analyze?run_quantum=false")

        f_res = client.get("/freeze-plan")
        assert f_res.status_code == 200
        fdata = f_res.json()
        assert fdata["loops_broken"] == fdata["total_loops"] and fdata["total_loops"] > 0

        s_res = client.post(
            "/simulate/launderer",
            json={"split_parts": 2, "extra_hops": 1, "delay_hours": 6.0, "run_quantum": False},
        )
        assert s_res.status_code == 200
        sdata = s_res.json()
        assert sdata["rules"]["missed_count"] > 0
