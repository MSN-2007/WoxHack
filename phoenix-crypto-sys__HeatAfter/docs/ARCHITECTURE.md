# HeatAfter System Architecture (v2)

**HeatAfter — Predicting the Chain Reaction of Extreme Heat**  
Pilot City: **Hyderabad, Telangana, India** (WoxHack Problem Statement 8.3)

## Overview

The backend is a standalone, modular Python REST service built with **FastAPI**, **Pydantic**, **SQLAlchemy**, **Pandas/NumPy**, and **SQLite** (MySQL-compatible schema for deployment via `pymysql`). It is strictly decoupled from the frontend and 2D/3D renderer (**MapLibre GL JS + Deck.gl** or optional **Google Photorealistic 3D Tiles + Deck.gl**).

## Backend Modules

```text
backend/
├── main.py                        # FastAPI app, CORS, lifespan auto-seeding, /, /health, /metadata, /map/geojson
├── config.py                      # Central config: sensitivities, cascade DAG, risk weights, LOW/CENTRAL/HIGH profiles
├── api/
│   ├── routes/
│   │   ├── zones.py               # GET /zones, GET /zones/{zone_id}
│   │   ├── simulation.py          # POST /simulate, POST /simulate/uncertainty
│   │   ├── risk.py                # GET /risk/rankings
│   │   └── recommendations.py     # GET /recommendations
│   └── schemas/                   # Pydantic request/response contracts
├── core/
│   ├── data_loader.py             # JSON/CSV readers + URL-safe zone slugification
│   ├── data_validator.py          # Bounds, coordinate, parity, and formula audit
│   ├── heat_engine.py             # Target temperature (43/45/47°C/custom) & delta scenarios
│   ├── impact_engine.py           # Sector-specific direct heat + grid/water/transport disruption drivers
│   ├── cascade_engine.py          # 1-pass topological DAG cascade (prevents circular feedback loops)
│   ├── uncertainty_engine.py      # LOW / CENTRAL / HIGH assumption sensitivity analysis
│   ├── vulnerability_engine.py    # Risk decomposition, rank deltas, unobserved exposure policy
│   ├── recommendation_engine.py   # Score-driven preparedness actions
│   └── simulation_service.py      # End-to-end orchestrator + RFC 7946 GeoJSON FeatureCollection builder
├── database/
│   ├── connection.py              # SQLAlchemy engine/session factory (SQLite default, MySQL-ready)
│   ├── models.py                  # ORM tables (zones with lat/lng, metadata, runs, results, recommendations)
│   ├── repository.py              # Idempotent seeding & persistence
│   └── seed.py                    # CLI seed entry point
└── tests/                         # Pytest suite (27 tests across data, risk, simulation, uncertainty, API)
```

## Calculation Pipeline Order

1. **Heat Scenario (`heat_engine.py`)**: Resolves `effective_temp_c` from `target_temp_c` (`43°C`, `45°C`, `47°C`, custom) or `delta_temp_c` (or baseline).
2. **Direct Sector Impacts (`impact_engine.py`)**: Computes heat-induced stress and exogenous scenario shocks (grid capacity reduction %, water disruption, transport disruption) independently per sector.
3. **Topological Cascade (`cascade_engine.py`)**: Propagates indirect strain in strict DAG order (`Electricity -> Water & Transport -> Healthcare`) with zero circular feedback loops.
4. **Uncertainty Bands (`uncertainty_engine.py`)**: Evaluates the same scenario across `LOW`, `CENTRAL`, and `HIGH` profiles to expose risk ranges and rank shifts.
5. **Vulnerability Ranking & Recommendations (`vulnerability_engine.py`, `recommendation_engine.py`)**: Computes `risk_direct`, `cascade_contribution`, `risk_score`, `rank_change`, and actionable preparedness guidance.
6. **Map Export (`simulation_service.py`)**: Builds valid GeoJSON `Point` features (`[lng, lat]`) + `cascade_connections` for Deck.gl / MapLibre.
