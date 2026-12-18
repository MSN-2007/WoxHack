"""Routine web app end-to-end check: all FastAPI endpoints + Vite frontend build."""

import io
import shutil
import subprocess
from pathlib import Path
from fastapi.testclient import TestClient
from api.index import app as vercel_app
from backend.main import app

ROOT = Path(__file__).resolve().parent.parent


def test_webapp_full_api_flow():
    with TestClient(app) as client:
        # 1. Health & OpenAPI
        h = client.get("/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"

        openapi = client.get("/openapi.json")
        assert openapi.status_code == 200
        paths = openapi.json()["paths"]
        for expected in ("/upload", "/analyze", "/graph", "/alerts", "/accounts/{account_id}"):
            assert expected in paths

        # 2. Load seeded demo & run full analysis (Classical + Quantum)
        demo = client.post("/demo/load?seed=42")
        assert demo.status_code == 200
        assert demo.json()["n_transactions"] == 5000

        analyzed = client.post("/analyze")
        assert analyzed.status_code == 200
        adata = analyzed.json()
        assert adata["summary"]["alert_count"] >= 30
        assert "classical_4f" in adata["model_comparison"]
        assert "quantum_4f" in adata["model_comparison"]

        # 3. Alerts, Graph, Metrics, and Account detail
        alerts_res = client.get("/alerts")
        assert alerts_res.status_code == 200
        alerts = alerts_res.json()["alerts"]
        assert len(alerts) == adata["summary"]["alert_count"]
        primary = alerts[0]["primary_account"]

        graph_res = client.get("/graph?pattern=all&max_edges=250")
        assert graph_res.status_code == 200
        g = graph_res.json()
        assert len(g["nodes"]) > 0 and len(g["edges"]) > 0

        acct_res = client.get(f"/accounts/{primary}")
        assert acct_res.status_code == 200
        acct = acct_res.json()
        assert acct["account"] == primary
        assert acct["disposition"] == "open"
        assert len(acct["reasons"]) >= 1
        assert len(acct["transactions"]) >= 1

        # Risk-ranked account directory, case disposition persistence, and SAR CSV export
        dir_res = client.get("/accounts?only_flagged=true&limit=20")
        assert dir_res.status_code == 200
        assert dir_res.json()["count"] > 0

        disp_res = client.post(
            f"/accounts/{primary}/disposition",
            json={"status": "escalated_sar", "note": "Verified cyclic layering"},
        )
        assert disp_res.status_code == 200
        assert disp_res.json()["status"] == "escalated_sar"

        sar_res = client.get("/export/sar")
        assert sar_res.status_code == 200
        assert "account,risk_score,disposition" in sar_res.text
        assert primary in sar_res.text

        missing_acct = client.get("/accounts/DOES_NOT_EXIST_9999")
        assert missing_acct.status_code == 404

        metrics_res = client.get("/metrics")
        assert metrics_res.status_code == 200
        assert metrics_res.json()["has_run"] is True

        # 4. Upload small valid CSV & bad CSV rejection
        good_csv = (
            "from,to,amount,time\n"
            "U1,U2,5000,2026-02-01T10:00:00Z\n"
            "U2,U3,4900,2026-02-01T10:30:00Z\n"
            "U3,U1,4800,2026-02-01T11:00:00Z\n"
        )
        up_ok = client.post(
            "/upload",
            files={"file": ("small.csv", io.BytesIO(good_csv.encode("utf-8")), "text/csv")},
        )
        assert up_ok.status_code == 200
        assert up_ok.json()["n_transactions"] == 3

        re_an = client.post("/analyze?run_quantum=false")
        assert re_an.status_code == 200
        assert re_an.json()["summary"]["counts_by_pattern"]["loop"] == 1

        bad_csv = "colA,colB\n1,2\n"
        up_bad = client.post(
            "/upload",
            files={"file": ("bad.csv", io.BytesIO(bad_csv.encode("utf-8")), "text/csv")},
        )
        assert up_bad.status_code == 400

        # Restore seeded demo so local DB stays populated for UI
        client.post("/demo/load?seed=42")
        client.post("/analyze?run_quantum=true")


def test_vercel_api_prefix_mount():
    with TestClient(vercel_app) as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"
        # Cold-start self-healing endpoints return valid populated data
        m = client.get("/api/metrics")
        assert m.status_code == 200
        assert m.json()["has_run"] is True
        a = client.get("/api/alerts")
        assert a.status_code == 200
        assert a.json()["count"] >= 30
        acct = client.get("/api/accounts/ACC_0001")
        assert acct.status_code == 200
        assert acct.json()["account"] == "ACC_0001"
        sar = client.get("/api/export/sar")
        assert sar.status_code == 200
        assert "account,risk_score,disposition" in sar.text


def test_frontend_builds_cleanly():
    npm_exe = shutil.which("npm.cmd") or shutil.which("npm")
    assert npm_exe is not None, "npm is required for frontend build check"
    proc = subprocess.run(
        [npm_exe, "run", "build"],
        cwd=str(ROOT / "frontend"),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"Frontend build failed:\n{proc.stdout}\n{proc.stderr}"
