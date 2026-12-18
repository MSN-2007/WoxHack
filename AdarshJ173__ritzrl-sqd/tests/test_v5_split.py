"""Phase 5 leakage checks (PREREGISTRATION_V5.md)."""
import hashlib
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
CONF = {"mol": "N2/cc-pVDZ CAS(10e,12o)", "bonds_A": [1.22, 1.52, 1.82, 2.12, 2.48, 3.20],
        "noise": "independent bit-flip p=0.05 per measured qubit", "draws": [1000, 1001, 1002, 1003, 1004],
        "budgets": [80, 160, 240],
        "zero_shot": {"HF": "cc-pVDZ 12-orbital active space, 3 bonds from build script (equilibrium, 1.5x, 2x)",
                      "CO": "same"}}
HASH = "3401511e2420c338cb56d8676130338c13b64defa12f304945aa70b9e86c913e"
DEV_BONDS = [0.90, 1.00, 1.15, 1.30, 1.45, 1.60, 1.75, 1.90, 2.05, 2.20, 2.40, 2.60, 2.80, 3.00]


def test_hash_matches_preregistration():
    assert hashlib.sha256(json.dumps(CONF, sort_keys=True).encode()).hexdigest() == HASH
    assert HASH in (ROOT / "PREREGISTRATION_V5.md").read_text()


def test_confirmatory_bonds_are_not_development_bonds():
    for b in CONF["bonds_A"]:
        assert min(abs(b - d) for d in DEV_BONDS) > 0.01, b


def test_no_corpus_touches_confirmatory_systems():
    corpus = ROOT / "results" / "v5" / "corpus"
    if not corpus.exists():
        return
    for f in corpus.rglob("*.json"):
        meta = json.loads(f.read_text()).get("meta", {})
        mol = str(meta.get("mol", ""))
        assert not mol.upper().startswith(("CO", "HF")), f
        if mol.upper().startswith("N2"):
            assert all(abs(float(meta.get("r", 0)) - b) > 0.01 for b in CONF["bonds_A"]), f
