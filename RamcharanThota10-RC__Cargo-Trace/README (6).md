# CargoTrace AI – Lost and Misrouted Cargo Recovery

**Track. Detect. Recover.**

CargoTrace AI is an intelligent, full-stack logistics operations and cargo recovery platform. It tracks shipments across warehouse hubs, detects delayed/lost/misrouted cargo, extracts package label details using Tesseract OCR, matches unidentified packages against shipment records, evaluates route disruption risks, and recommends actionable recovery steps.

---

## Key Features

- **Operations Dashboard:** Real-time KPIs (active shipments, warehouse utilization, open recovery cases, package scans), shipment status distribution chart, and live checkpoint feed.
- **Shipment Tracking & Journey Timeline:** Searchable shipments, quick-track lookup, new shipment registration, and chronological custody event logging.
- **Lost, Delayed & Misrouted Cargo Detection:** Automated detection of delayed, missing-scan, misrouted, inactive and unclaimed cases across shipments, tracking events, and unidentified packages.
- **Package Scanner & OCR:** Multipart image upload (`JPG`, `PNG`, `WEBP`) with SHA-256 verification, Pillow/NumPy preprocessing, multi-PSM Tesseract OCR extraction, confidence/warnings, and manual-entry fallback.
- **Intelligent Package Matching & Linking:** Similarity-based candidate ranking with confidence scores, explainable reasons, and database linking (`PATCH /api/v1/package-images/{id}`).
- **Warehouse & Route Monitoring:** Hub capacity/temperature tracking, corridor status updates, and dynamic AI route risk evaluation.
- **Recovery Centre:** Case management, investigation notes, and AI-generated recovery action plans.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React.js, Vite, Tailwind CSS, Lucide Icons |
| **Backend** | Python, FastAPI, SQLAlchemy, Pydantic |
| **Database** | SQLite (default local) / MySQL (`PyMySQL` + `backend/sql/schema.sql`) |
| **AI / OCR** | Pandas, Pillow, NumPy, PyTesseract (Tesseract OCR), `difflib` |
| **Testing** | Pytest, FastAPI `TestClient` |

---

## Project Structure & Ownership

```
.
├── ai_modules/                 # [Developer 1 - AI/ML] Core intelligence modules
│   ├── anomaly.py              # Delayed, missing scan, misrouted, inactive & unclaimed detection
│   ├── data_processing.py      # Dataset loading & normalization
│   ├── matching.py             # Explainable package-to-shipment similarity scoring
│   ├── ocr.py                  # Package label image OCR extraction
│   └── recovery.py             # Problem classification & corrective action recommendations
├── dataset/                    # [Developer 1] Starter CSV datasets
│   ├── shipments.csv
│   ├── tracking_events.csv
│   ├── unidentified_packages.csv
│   └── warehouses.csv
├── tests/ai/                   # [Developer 1] AI module unit tests
├── backend/                    # [Developer 2 - Full-Stack] FastAPI backend
│   ├── app/
│   │   ├── ai_integration/     # AI contracts and service bridge
│   │   ├── models/             # SQLAlchemy ORM models
│   │   ├── routers/            # Shipments, warehouses, routes, images, recovery, AI contracts
│   │   ├── schemas/            # Pydantic schemas & APIResponse[T]
│   │   └── services/           # File storage & idempotent seeder
│   ├── sql/                    # MySQL schema.sql & seed.sql
│   └── tests/                  # API integration tests
├── frontend/                   # [Developer 2] React + Vite + Tailwind CSS dashboard
│   └── src/pages/              # Overview, Shipments, Package Upload, Network, Recovery, AI Contracts
├── .github/CODEOWNERS          # GitHub ownership protection
├── DEMO_GUIDE.md               # Hackathon demonstration script
├── FINAL_REPORT.md             # Feature & endpoint summary
├── FINAL_TESTING_REPORT.md     # End-to-end verification report
└── TEAM_WORKFLOW.md            # Two-developer GitHub workflow
```

---

## Quick Start

### 1. Prerequisites
- **Python 3.11+**
- **Node.js LTS** (for frontend development/builds)
- **Tesseract OCR** (optional, for live image OCR; auto-detected at `C:\Program Files\Tesseract-OCR\tesseract.exe` on Windows)
- **MySQL** (optional; SQLite is used by default)

### 2. Clone the Repository
```powershell
git clone <your-repository-url>
cd <repository-folder>
python -m venv venv
.\venv\Scripts\Activate.ps1   # macOS/Linux: source venv/bin/activate
```

### 3. Install & Run Backend
```powershell
cd backend
cp .env.example .env
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
Add `--reload` during development.

- **Application URL:** `http://127.0.0.1:8000`
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`

### 4. Database Setup (Optional, MySQL)
Run `backend/sql/schema.sql` against your MySQL instance and set your connection details in `backend/.env`. To create and fill demo data automatically, set `AUTO_INIT_DB=true` and `AUTO_SEED_DEMO_DATA=true`.

### 5. Frontend Development (Optional)
```powershell
cd frontend
npm install
npm run dev
```
Development URL: `http://127.0.0.1:5173`

---

## Running Tests

```powershell
# AI / ML module tests (from repo root)
python -m pytest tests/ai -v

# Backend API tests
cd backend
python -m pytest tests -v
```
