"""Phase 1 smoke tests: FastAPI health + quantum kernel."""

from fastapi.testclient import TestClient
from backend.main import app
from ml.quantum_smoke import run_smoke_test


def test_health():
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["db_ready"] is True


def test_quantum_smoke():
    res = run_smoke_test()
    assert res["kernel_shape"] == (6, 6)
    assert res["train_accuracy"] == 1.0
