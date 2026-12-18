# HeatAfter — Predicting the Chain Reaction of Extreme Heat

> **"Don't just see where the heat is. Understand what the heat can cause next."**

**HeatAfter** is a modular urban heat intelligence and cascading infrastructure simulation platform built for **WoxHack Problem Statement 8.3**, piloted on **Hyderabad, Telangana, India**. It models how extreme heat and targeted infrastructure shocks propagate across interconnected electricity, water, transportation, and healthcare systems—and visualizes those impacts on an interactive 3D Hyderabad map.

---

## Team Nexus

**Team Name:** Team Nexus

| # | Member Name | Roll Number |
| :---: | :--- | :--- |
| 1 | PARTH BAJAJ | `25WU0104016` |
| 2 | NAND PATEL | `25WU0104015` |
| 3 | NAYAN PATIL | `25WU0104035` |
| 4 | RISHIT SOGANI | `25WU0104019` |
| 5 | SAATVIK LABISHETTY | `25WU0104021` |

---

## Objectives & Solution

Extreme heat events rarely stress one urban system in isolation. A surge in cooling electricity demand can strain feeders, reduce water pumping capacity, disrupt transit corridors, and compound hospital heat-illness demand simultaneously.

HeatAfter provides:
- A **transparent, deterministic Python simulation backend** separating direct heat/disruption shocks from indirect cascading dependencies.
- An **interactive React + MapLibre GL JS + Deck.gl web platform** allowing planners and responders to test hypothetical scenarios, inspect dependency chains, compare assumption sensitivity, and review zone-level preparedness actions.

---

## Application Features

1. **Overview / Command Centre (`/`)**
   - Editorial summary of the 14 Hyderabad demonstration zones, highest-risk zone, average composite risk, elevated-risk zone count, live 3D map preview, and active scenario status.
2. **Interactive 3D Hyderabad Heat Map (`/map`)**
   - Built with **MapLibre GL JS** and **Deck.gl** (`ColumnLayer`, `ScatterplotLayer`, `HeatmapLayer`, `TextLayer`) over a dark Carto basemap.
   - Layer switcher for **Overall Risk**, **Electricity**, **Water**, **Transport**, **Healthcare**, **Heat Intensity**, and **Cascade Impact**, with smooth camera focus, reset view, hover tooltips, and a click-to-inspect Zone Inspector panel backed by `/zones/{zone_id}` and `/recommendations`.
3. **What-If Simulation Engine (`/simulate`)**
   - Temperature controls (`Baseline`, `43°C`, `45°C`, `47°C`, custom absolute `°C`, or relative `+ΔT`), electricity grid capacity reduction (`0%`, `10%`, `20%`, `30%`, or custom `%`), water disruption (`0.0–0.8`), transport disruption (`0.0–0.8`), `LOW`/`CENTRAL`/`HIGH` assumption profile, and single/multi/all-zone targeting.
   - Displays baseline-vs-scenario comparison tables, rank shift charts, CSV/JSON export, and browser session history.
4. **Cascade Intelligence (`/cascade`)**
   - Interactive topological DAG diagram (`Extreme Heat -> Electricity -> Water & Transport -> Healthcare`) showing baseline stress, heat delta, disruption shock delta, incoming dependency edges, additional cascade stress, final stress, and plain-English chain explanations.
5. **Risk Analysis & Vulnerability Ranking (`/risk`)**
   - Searchable, filterable, sortable 14-zone ranking table with direct risk vs. cascade contribution bars, grouped sector stress comparison, rank shift tracking, and explicit reporting of unobserved exposure/capacity indicators.
6. **Uncertainty Analysis (`/uncertainty`)**
   - Side-by-side comparison of any scenario under **LOW**, **CENTRAL**, and **HIGH** assumption profiles (`POST /simulate/uncertainty`), highlighting risk ranges, rank volatility, and zones that remain high-risk across all three profiles.
7. **Preparedness Recommendations (`/recommendations`)**
   - Actionable operational guidance grouped by Electricity, Water, Transportation, and Healthcare and filtered by zone, sector, and priority level, explicitly distinguished from official government directives.
8. **About & Data Transparency (`/about`)**
   - Provenance disclosures, methodology, formulas, technology stack, and model limitations.

---

## Architecture & Technology Stack

### Backend (`backend/`)
- **Language & Runtime:** Python 3.11+
- **API Framework:** FastAPI + Uvicorn
- **Validation & Configuration:** Pydantic + Pydantic Settings (`.env`)
- **Data Processing:** Pandas + NumPy
- **Database & ORM:** SQLAlchemy 2.0 (`SQLite` default for local development; `PyMySQL` included for future MySQL deployment)
- **Testing:** Pytest + HTTPX

### Frontend (`frontend/`)
- **Framework:** React 19 + TypeScript + Vite 6
- **Styling & Icons:** Tailwind CSS v4 + Lucide React (`Space Grotesk`, `DM Sans`, `IBM Plex Mono`)
- **Geospatial & 3D Rendering:** MapLibre GL JS + Deck.gl (`@deck.gl/core`, `@deck.gl/layers`, `@deck.gl/aggregation-layers`, `@deck.gl/mapbox`)
- **Routing:** React Router v7

### Backend–Frontend Integration
- FastAPI enables configurable CORS via `CORS_ORIGINS` (default includes `http://localhost:5173` and `http://127.0.0.1:5173`).
- The frontend reads `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`) through a centralized typed API client in `frontend/src/api/`.
- Map visualizations consume live RFC 7946 `Point` GeoJSON directly from `GET /map/geojson`.

---

## REST API Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Backend service overview and endpoint directory |
| `GET` | `/health` | Service health check, DB connectivity, and seeded zone count |
| `GET` | `/zones` | All 14 canonical zones with `lat`/`lng` locality anchors and provenance |
| `GET` | `/zones/{zone_id}` | Single zone lookup by slug (`dilsukhnagar`), name, or rank (`1–14`) |
| `GET` | `/risk/rankings` | Ranked zones with `risk_direct`, `cascade_contribution`, and `rank_change` |
| `GET` | `/recommendations` | Zone-level priority actions tied to simulated sector stress |
| `GET` | `/metadata` | Dataset provenance, units, assumptions, and quality audit summary |
| `GET` | `/map/geojson` | Map-ready RFC 7946 `Point` GeoJSON FeatureCollection + cascade connections |
| `POST` | `/simulate` | Run conditional what-if heat and infrastructure disruption scenario |
| `POST` | `/simulate/uncertainty` | Run identical scenario across `LOW`, `CENTRAL`, and `HIGH` profiles |

Full request/response examples are available in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) and live at `http://127.0.0.1:8000/docs`.

---

## Dataset Description & Limitations

- **Canonical Dataset:** **Synthetic/Hybrid Hyderabad Demonstration Dataset** (`2.0.0-starter-hybrid`, `data_status: synthetic_hybrid_scenario_input`, `confidence: low_prototype_scenario`), stored unchanged in `backend/data/raw/` and `data/sample/` (`zones.json`, `zones.csv`, `README.md`).
- **Not Live Telemetry or Satellite Measurements:** The supplied temperatures (`temp_c`) and sector stress indices are hypothetical scenario-model inputs—**not** real-time utility telemetry, verified IMD air temperature observations, or satellite Land Surface Temperature (LST) retrievals.
- **Locality Anchor Points Only:** Supplied `lat` and `lng` coordinates are locality map anchors for point and heatmap visualization, **not** surveyed administrative ward polygon boundaries.
- **Non-Statistical Uncertainty:** The `LOW`, `CENTRAL`, and `HIGH` uncertainty bands represent **deterministic assumption sensitivity analysis**, **not** statistically calibrated confidence intervals or failure probabilities.
- **Unobserved Exposure Indicators:** Zone-level population exposure and hospital bed capacity are not present in the starter dataset and are explicitly flagged as `unobserved_not_treated_as_zero` rather than treated as zero vulnerability.

---

## Methodology & Implemented Formulas

All coefficients are centralized in [backend/config.py](backend/config.py) and documented in [docs/FORMULAS.md](docs/FORMULAS.md):

1. **Canonical Baseline Formulas (preserved at `ΔT = 0°C`):**
   - `risk_direct = (power_stress + water_stress + transport_stress + hospital_stress) / 4`
   - `risk_score = clamp(risk_direct + 0.10 * cascade_strength, 0, 1)`
2. **Scenario Temperature (`heat_engine.py`):**
   - Absolute target (`43°C`, `45°C`, `47°C`, custom): `T_eff = target_temp_c`, `ΔT = T_eff - T_base`
   - Relative perturbation: `T_eff = T_base + delta_temp_c`
3. **Direct Sector Stress (`impact_engine.py`):**
   - Positive deltas scale smoothly by remaining headroom `(1 - S_base)` to prevent threshold cliffs and keep values in `[0, 1]`:
     `delta_S = min(1 - S_base, raw_response * (1 - S_base))`
   - Sector sensitivities: Electricity `0.048/°C` + grid capacity reduction (`0.65 * grid_pct/100`), Water `0.032/°C` + water shock, Transportation `0.036/°C` + smooth ramp above `40°C` + transport shock, Healthcare `0.038/°C` + smooth ramp above `41°C`.
4. **Topological Cascade DAG (`cascade_engine.py`):**
   - 1-pass acyclic propagation preventing circular runaway loops:
     - `power -> water` (`0.35`), `power -> transport` (`0.20`), `power -> hospital` (`0.25`), `water -> hospital` (`0.30`), `transport -> hospital` (`0.20`)
     - `C_eff = clamp(C_base + 2.5 * sum(indirect_deltas), 0, 1)`
5. **Assumption Sensitivity Profiles (`uncertainty_engine.py`):**
   - `LOW`: `0.70x` heat, `0.75x` grid, `0.65x` cascade
   - `CENTRAL`: `1.00x` heat, `1.00x` grid, `1.00x` cascade
   - `HIGH`: `1.35x` heat, `1.25x` grid, `1.35x` cascade
6. **Composite Risk & Rank Shift (`vulnerability_engine.py`):**
   - `risk_direct = sum(w_s * S_final)` (default `0.25` each), `cascade_contribution = 0.10 * C_eff`, `risk_score = clamp(risk_direct + cascade_contribution, 0, 1)`
   - `rank_change = baseline_rank - scenario_rank` (`+` indicates higher risk priority than baseline).

---

## Project Structure

```text
HeatAfter/
├── backend/
│   ├── main.py                        # FastAPI app, CORS, lifespan seed, /map/geojson, /health, /metadata
│   ├── config.py                      # Central config: sensitivities, DAG edges, weights, LOW/CENTRAL/HIGH
│   ├── api/
│   │   ├── routes/                    # zones.py, simulation.py, risk.py, recommendations.py
│   │   └── schemas/                   # Pydantic request/response contracts
│   ├── core/                          # data_loader, data_validator, heat, impact, cascade, uncertainty,
│   │                                  # vulnerability, recommendation, simulation_service
│   ├── database/                      # connection.py, models.py, repository.py, seed.py
│   ├── data/                          # raw/ (v2 canonical files), processed/, metadata/
│   └── tests/                         # test_data.py, test_risk.py, test_simulation.py, test_api.py
├── frontend/
│   ├── index.html                     # Space Grotesk, DM Sans, IBM Plex Mono fonts
│   ├── package.json                   # React 19, Vite 6, Tailwind v4, MapLibre GL JS, Deck.gl
│   ├── .env.example                   # VITE_API_BASE_URL configuration
│   ├── README.md                      # Frontend setup, build, and architecture guide
│   └── src/
│       ├── api/                       # Typed endpoint modules (client, zones, simulations, etc.)
│       ├── components/                # layout/, maps/, charts/, shared/
│       ├── hooks/                     # useHeatAfterContext.tsx
│       ├── pages/                     # Overview, HeatMap, Simulations, Cascade, Risk, Uncertainty, Recs, About
│       ├── styles/                    # index.css design tokens
│       ├── types/                     # api.ts interfaces matching backend schemas
│       └── utils/                     # format.ts helpers
├── data/
│   ├── sample/                        # Canonical v2 starter dataset files
│   ├── raw/                           # Local ZIP archive (ignored by Git)
│   └── archive_v1/                    # Archived v1 files (ignored by Git)
├── docs/                              # ARCHITECTURE.md, API_DOCUMENTATION.md, DATA_DICTIONARY.md,
│                                      # DATA_SOURCES.md, FORMULAS.md
├── .env.example                       # Backend environment configuration template
├── requirements.txt                   # Python dependencies
├── TEAM_INFO.txt                      # Team Nexus roster and roll numbers
└── README.md                          # Project documentation
```

---

## Installation, Setup & Running

### 1. Backend Setup
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python -m backend.database.seed
```

### 2. Frontend Setup
```powershell
cd frontend
Copy-Item .env.example .env
npm install
cd ..
```

### 3. Environment Variables
- **Backend (`.env` from `.env.example`):**
  - `DATABASE_URL` (default `sqlite:///./backend/data/processed/heatafter.db`; supports `mysql+pymysql://...`)
  - `CORS_ORIGINS` (default `http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173`)
  - `APP_ENV`, `DEBUG`, `LOG_LEVEL`
- **Frontend (`frontend/.env` from `frontend/.env.example`):**
  - `VITE_API_BASE_URL=http://127.0.0.1:8000`

### 4. Start the Application
```powershell
# Terminal 1 — FastAPI Backend (http://127.0.0.1:8000)
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000

# Terminal 2 — React + Vite Frontend (http://127.0.0.1:5173)
cd frontend
npm run dev
```

---

## Testing & Verification

```powershell
# Backend unit & API integration tests (27 tests)
.\.venv\Scripts\python.exe -m pytest -v backend/tests

# Frontend TypeScript check & production bundle
cd frontend
npm run typecheck
npm run build
```

---

## Future Improvements & Known Limitations

- **Empirical Calibration & Real Data Ingestion:** Integrate Landsat 8/9 LST, ERA5-Land, IMD weather station observations, GHMC ward boundaries, WorldPop population grids, and OpenStreetMap infrastructure layers (cataloged in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md); not yet retrieved or validated).
- **Spatial Adjacency Spillover:** Current cascades propagate across sectors within each zone; cross-zone power feeder and road corridor topologies can be added once utility network data is available.
- **Persistent Simulation History API:** Individual simulation runs and results are persisted in SQLite (`simulation_runs`, `simulation_results`), while the frontend session history list is currently stored in `sessionStorage` until a dedicated `GET /simulations` history endpoint is added.

---

## Additional Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [API Documentation & Frontend Integration](docs/API_DOCUMENTATION.md)
- [Formulas & Model Assumptions](docs/FORMULAS.md)
- [Data Sources & Provenance](docs/DATA_SOURCES.md)
- [Data Dictionary](docs/DATA_DICTIONARY.md)
- [Frontend Guide](frontend/README.md)
