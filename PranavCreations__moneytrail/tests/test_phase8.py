"""Phase 8 tests: unseen file verification and bad-input handling."""

import io
from pathlib import Path
from fastapi.testclient import TestClient
from backend.main import app

UNSEEN_PATH = Path(__file__).resolve().parent.parent / "data" / "unseen_sample.csv"


def test_unseen_file_end_to_end():
    assert UNSEEN_PATH.exists(), "data/unseen_sample.csv must exist"
    with TestClient(app) as client:
        with open(UNSEEN_PATH, "rb") as f:
            up = client.post("/upload", files={"file": ("unseen_sample.csv", f, "text/csv")})
        assert up.status_code == 200
        assert up.json()["n_transactions"] == 1500

        an = client.post("/analyze?run_quantum=true")
        assert an.status_code == 200
        data = an.json()
        assert data["summary"]["dataset_name"] == "unseen_sample.csv"
        assert data["summary"]["alert_count"] >= 5

        fz = client.get("/freeze-plan")
        assert fz.status_code == 200
        assert fz.json()["loops_broken"] == fz.json()["total_loops"]

        sim = client.post(
            "/simulate/launderer",
            json={"split_parts": 2, "extra_hops": 1, "delay_hours": 5.0, "run_quantum": False},
        )
        assert sim.status_code == 200
        assert sim.json()["transactions_after"] > sim.json()["transactions_before"]

        # Restore seeded 5,000-tx demo for live UI
        client.post("/demo/load?seed=42")
        client.post("/analyze?run_quantum=true")


def test_bad_input_handling():
    with TestClient(app) as client:
        bad_cases = [
            ("notes.txt", b"from,to,amount,time\nA,B,10,2026-01-01T00:00:00Z\n"),
            ("empty.csv", b""),
            ("headers_only.csv", b"from,to,amount,time\n"),
            ("missing_cols.csv", b"from,to,amount\nA,B,100\n"),
            ("null_acct.csv", b"from,to,amount,time\n,B,100,2026-01-01T00:00:00Z\n"),
            ("neg_amt.csv", b"from,to,amount,time\nA,B,-50,2026-01-01T00:00:00Z\n"),
            ("nan_amt.csv", b"from,to,amount,time\nA,B,abc,2026-01-01T00:00:00Z\n"),
            ("bad_time.csv", b"from,to,amount,time\nA,B,100,not-a-date\n"),
            ("corrupt.csv", b"\xff\xfe\x00\x00"),
        ]
        for fname, payload in bad_cases:
            res = client.post(
                "/upload",
                files={"file": (fname, io.BytesIO(payload), "text/csv")},
            )
            assert res.status_code == 400, f"Expected 400 for {fname}, got {res.status_code}"

        # Duplicate tx_id values in valid CSV should be auto-reindexed cleanly
        dup_csv = (
            b"tx_id,from,to,amount,time\n"
            b"DUP_1,A,B,5000,2026-02-01T10:00:00Z\n"
            b"DUP_1,B,C,4900,2026-02-01T11:00:00Z\n"
            b"DUP_1,C,A,4800,2026-02-01T12:00:00Z\n"
        )
        ok = client.post("/upload", files={"file": ("dup.csv", io.BytesIO(dup_csv), "text/csv")})
        assert ok.status_code == 200
        assert ok.json()["n_transactions"] == 3

        # Out-of-range simulation parameters should return 422
        bad_sim = client.post(
            "/simulate/launderer",
            json={"split_parts": 99, "extra_hops": 0, "delay_hours": 1.0},
        )
        assert bad_sim.status_code == 422

        # Restore seeded demo
        client.post("/demo/load?seed=42")
        client.post("/analyze?run_quantum=false")
