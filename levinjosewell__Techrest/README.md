# TECHREST — PLAYTRACE

**Your gameplay. Decoded.**

PLAYTRACE is a multi-game performance intelligence prototype for **PUBG PC, Counter-Strike 2 (CS2), and Fortnite**. It turns match statistics into game-specific metrics and explainable coaching recommendations.

## What the prototype does

- Select one of the three supported games.
- Enter statistics from a completed match or load a clearly labelled demo dataset.
- Calculate game-specific performance metrics and a prototype performance index.
- Generate coaching insights tied to the statistics submitted.
- Save match reports to a local SQLite database and review match history.
- Use QUICKDRAW as an optional browser-based mechanics warm-up.

## Game-specific analysis

| Game | Core match statistics | Example analysis |
|---|---|---|
| PUBG PC | Kills, deaths, damage, survival time, placement | K/D, survival and rotation opportunities, combat conversion |
| CS2 | Kills, deaths, assists, ADR, headshot rate, KAST, rounds | Round impact, aim consistency, team involvement, utility |
| Fortnite | Eliminations, deaths, damage, placement, accuracy | Combat efficiency, positioning, accuracy and build/edit activity |

## Technology

- **Frontend:** Next.js 15, React 19, TypeScript
- **Backend:** Python, FastAPI, Pydantic
- **Storage:** SQLite
- **Analytics:** Game-specific deterministic rules and derived metrics

## Run locally

### Backend (PowerShell)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

API docs: http://127.0.0.1:8000/docs

### Frontend (second terminal)

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:3000.

## API routes

- `GET /api/v1/health` — health check
- `POST /api/v1/matches` — analyse and save a match
- `GET /api/v1/matches` — list saved match reports
- `GET /api/v1/matches?game=CS2` — filter reports by game
- `POST /api/v1/sessions` and `GET /api/v1/sessions` — optional QUICKDRAW session endpoints

## Important prototype boundaries

- PLAYTRACE does **not** currently connect to game accounts, live game servers, match APIs, or replay files. Match statistics are manually entered or loaded from a labelled demo dataset.
- Coaching is a deterministic rules engine, not a trained machine-learning model or an external LLM.
- The performance index is an experimental composite estimate, not an official game rating or validated skill score.
- Insights are based only on the submitted statistics. Multiple matches are needed before treating a possible weakness as a consistent player pattern.
- SQLite data is stored locally on the machine running the backend.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the current implementation flow and detailed boundaries.
