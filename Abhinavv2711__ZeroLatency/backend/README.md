# RedRoom AI Backend (FastAPI)

## What this provides
- `POST /api/war-room/start` — 3-persona adversarial debate, returns rounds + risk_checklist + hardened_score
- `POST /api/qa/run` — calls crawler at `http://localhost:8001/crawl` (falls back to local mock if unavailable), fuzzes routes, returns discovered_routes + bugs + hardened_score
- `POST /api/qa/retest` — re-tests a single bug and returns fixed/still_failing with updated hardened_score
- Session state persisted in local SQLite at `backend/data/sessions.db`

## Requirements
- Python 3.10+

## Setup & run (Windows PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Server runs at `http://localhost:8000` with CORS enabled for `http://localhost:5173`.

## Quick smoke test
```powershell
# Start war room
$start = Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/war-room/start -ContentType "application/json" -Body '{"project_name":"Demo","idea_summary":"A SaaS dashboard for invoices","target_url":"http://localhost:3000"}'
$start

# Run QA (works even if crawler is not running; uses fallback mock)
Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/qa/run -ContentType "application/json" -Body (@{session_id=$start.session_id; target_url="http://localhost:3000"; risk_checklist=@("risk-1")} | ConvertTo-Json)

# Retest a bug
Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/qa/retest -ContentType "application/json" -Body (@{session_id=$start.session_id; bug_id="bug-1"} | ConvertTo-Json)
```

## Notes
- The crawler integration expects `POST http://localhost:8001/crawl` with `{"target_url": "..."}` and a response containing `discovered_routes` (or `routes`). If the crawler is down, the backend returns a deterministic mock surface map so the flow remains testable.
