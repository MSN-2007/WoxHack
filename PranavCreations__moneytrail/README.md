# MoneyTrail

Quantum-enhanced financial fraud and anti-money-laundering (AML) prototype built with Python, FastAPI, SQLite, NetworkX, scikit-learn, Qiskit (`qiskit-machine-learning`), React + Vite, and Cytoscape.js.

## Architecture & Folders

- `data/`: Seeded 5,000-transaction generator (`generator.py`) with planted AML patterns (time-ordered loops, fan-in smurfing, fast pass-through mules) and innocent look-alikes (payroll, merchants, family transfers). Ground-truth labels (`labels_accounts.csv`, `labels_transactions.csv`) are stored separately from `transactions.csv`, plus `unseen_sample.csv` (1,500 txs) for upload testing.
- `ml/`:
  - `quantum_smoke.py`: Fast statevector quantum kernel sanity check.
  - `graph_rules.py`: Time-ordered bounded-loop, fan-in burst, and fast pass-through detectors with plain-English explanations.
  - `features.py`: 14 unlabeled per-account behavioral + 1-hop graph features (and 4-feature projection for quantum comparison).
  - `classical.py`: Classical RBF SVM trained on `seed=42` and evaluated on unseen `seed=1337`.
  - `quantum_compare.py`: Side-by-side 4-feature `FidelityStatevectorKernel` SVM vs Classical RBF SVM on identical `400` balanced training samples.
  - `standout.py`: **Launderer mode** (amount splitting, shell hops, delays) and **Minimum-harm freeze** (exact minimum hitting set over detected loops).
- `backend/`: FastAPI server (`main.py`) + SQLite persistence and model cache (`service.py`).
  - Endpoints: `/health`, `/demo/load`, `/upload`, `/analyze`, `/metrics`, `/graph`, `/alerts`, `/accounts/{account_id}`, `/simulate/launderer`, `/freeze-plan`.
- `frontend/`: React + Vite + Cytoscape.js workbench (`Network Graph`, `Alert List`, `"Why Flagged"` panel, `Model Comparison`, `Launderer Mode`, `Minimum-Harm Freeze`).
- `tests/`: Phase unit/integration tests and routine web app end-to-end + Vite build checks.

## Setup & Run Steps

### 1. Install Dependencies

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend
npm install
cd ..
```

### 2. One-Command Start

```powershell
.\start.ps1
```

Or run directly with the virtual environment Python:

```powershell
.\.venv\Scripts\python.exe run.py
```

- Backend API: `http://127.0.0.1:8000` (Swagger docs at `/docs`)
- Frontend UI: `http://localhost:5173` (Vite auto-selects the next open port if `5173` is reserved on Windows)

### 3. Run Tests & CLI Benchmarks

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ml.quantum_smoke
.\.venv\Scripts\python.exe -m ml.graph_rules
.\.venv\Scripts\python.exe -m ml.classical
.\.venv\Scripts\python.exe -m ml.quantum_compare
```

## Observed Benchmark Results

- **Rule-Based Graph Detector (`seed=42`, 5,000 txs):** `20` loop, `15` fan-in, `82` pass-through alerts (`TP=267, FP=2, FN=0, Precision=0.993, Recall=1.000`).
- **Classical RBF SVM (`14` features, train `seed=42` -> unseen `seed=1337`, 680 accts):** `Precision=0.9639, Recall=0.9541, F1=0.9590, ROC-AUC=0.9965`.
- **Fair 4-Feature Comparison (`400` balanced train samples, `200/200`, evaluated on unseen `seed=1337`):**
  - Classical RBF SVM (`4` scaled features): `Precision=0.7363, Recall=0.7551, F1=0.7456, ROC-AUC=0.9133` (`0.032s`).
  - Quantum `FidelityStatevectorKernel` SVM (`zz_feature_map`, `4` qubits, `reps=2`, depth `19`): `Precision=0.5430, Recall=0.7092, F1=0.6150, ROC-AUC=0.7874` (`8.924s`, `F1 delta = -0.1306`).
- **Minimum-Harm Freeze (`seed=42`):** Breaks `20 / 20` detected loops by freezing `20` of `84` loop accounts (`76.2%` fewer holds).

## Limitations

1. **Synthetic Data:** Transactions and look-alikes are generated via a seeded simulator rather than real bank ledger data; real AML schemes exhibit richer multi-currency, KYC, and cross-institution dynamics.
2. **Quantum Simulation Scale & Performance:** `FidelityStatevectorKernel` runs on Qiskit's classical statevector simulator (`4` qubits, `400` balanced samples). It is intentionally constrained to `4` features because statevector kernel evaluation scales quadratically with sample count and exponentially with qubit count, and `zz_feature_map` periodic phase encoding underperforms classical RBF on these 4 tabular features (`-0.1306` F1).
3. **Rule Window & Evasion Sensitivity:** Fixed time/amount thresholds miss heavily delayed (`>24h`), multi-hop (`>5` hops), or deeply split smurfing transfers, as demonstrated interactively in Launderer Mode.
4. **Prototype Persistence:** Uses a single local SQLite database (`data/moneytrail.db`) overwriting the active dataset per upload; production deployment would require multi-tenant isolation, authentication, and streaming ingestion.
