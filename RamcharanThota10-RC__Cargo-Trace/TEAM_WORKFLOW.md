# CargoTrace AI — Two-Developer Collaboration & GitHub Workflow

**Tagline:** Track. Detect. Recover.

This document defines strict ownership boundaries and GitHub collaboration rules so both developers can work in parallel in the same repository without merge conflicts or overwriting each other's code.

---

## 1. Directory Ownership Matrix

| Path | Owner | Scope |
| --- | --- | --- |
| `ai_modules/` | **Developer 1 (AI / ML / Data Science)** | `anomaly.py`, `ocr.py`, `matching.py`, `recovery.py`, `data_processing.py` |
| `dataset/` | **Developer 1 (AI / ML / Data Science)** | CSV/JSON shipment, warehouse, tracking event, and unidentified package datasets |
| `tests/ai/` | **Developer 1 (AI / ML / Data Science)** | Unit & pipeline tests for all AI/ML modules |
| `frontend/` | **Developer 2 (Full-Stack)** | React.js + Vite + Tailwind CSS logistics & recovery UI |
| `backend/` | **Developer 2 (Full-Stack)** | FastAPI REST APIs, MySQL schema/ORM, image uploads, AI/ML API contracts |
| `backend/tests/` | **Developer 2 (Full-Stack)** | FastAPI endpoint, database, upload, and contract tests |

---

## 2. GitHub Branching & PR Rules

1. **Never push directly to `main`.** Protect `main` and merge via Pull Requests.
2. **Prefix branches by workstream:**
   - Developer 1: `feat/ai-ocr`, `feat/ai-anomaly`, `feat/ai-matching`, `feat/ai-recovery`, `fix/ai-*`
   - Developer 2: `feat/ui-dashboard`, `feat/api-shipments`, `feat/db-mysql`, `fix/fullstack-*`
3. **Respect folder boundaries:**
   - Developer 1 only edits `ai_modules/`, `dataset/`, and `tests/ai/`.
   - Developer 2 only edits `frontend/` and `backend/`.
   - Only touch the shared contract (`backend/app/ai_integration/contracts.py`) via a coordinated PR reviewed by both developers.

---

## 3. How the AI/ML & Full-Stack Layers Connect

Developer 2 has already exposed three clean integration pathways in `backend/app/ai_integration/` and `/api/v1/ai/*`:

1. **In-process Python adapter (`CargoTraceAIProvider`):**
   - Implement `backend/app/ai_integration/contracts.py:CargoTraceAIProvider` wrapping `ai_modules/` functions (`ocr.py`, `anomaly.py`, `matching.py`, `recovery.py`) and register it via `register_ai_provider(...)`.
2. **External Python microservice (`AI_ML_SERVICE_URL`):**
   - Run `ai_modules/` behind a separate FastAPI/worker process exposing `/v1/analyze-package`, `/v1/match-package`, `/v1/evaluate-route-risk` and set `AI_ML_SERVICE_URL` in `backend/.env`.
3. **Asynchronous HTTP callbacks:**
   - Push structured JSON results directly to:
     - `POST /api/v1/ai/package-analyses/{image_id}/result`
     - `POST /api/v1/ai/recovery-matches/{case_id}/result`
     - `POST /api/v1/ai/route-risk/{route_id}/result`
   - Inspect live JSON schemas anytime at `GET /api/v1/ai/contracts` or in the UI under **AI/ML API & Contracts**.
