# HeatAfter Frontend

Interactive React + TypeScript + MapLibre GL JS + Deck.gl web application for **HeatAfter — Predicting the Chain Reaction of Extreme Heat** (Hyderabad pilot, WoxHack Problem Statement `8.3`).

## Technology Stack

- **React 19** + **TypeScript 5.8** + **Vite 6**
- **Tailwind CSS v4** (`Space Grotesk`, `DM Sans`, `IBM Plex Mono`)
- **MapLibre GL JS 5** + **Deck.gl 9** (`ColumnLayer`, `ScatterplotLayer`, `HeatmapLayer`, `TextLayer`)
- **React Router v7** + **Lucide React**

## Setup & Environment Variables

```powershell
cd frontend
Copy-Item .env.example .env
npm install
```

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | Base URL for the HeatAfter FastAPI backend |

> Ensure the FastAPI backend is running (`python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000`) and includes your frontend origin in `CORS_ORIGINS` (port `5173` is allowed by default).

## Development & Build Commands

```powershell
# TypeScript type-checking
npm run typecheck

# Start development server at http://127.0.0.1:5173
npm run dev

# Build production bundle into frontend/dist/
npm run build

# Preview production bundle locally
npm run preview
```

> **Windows Application Control Note:** [package.json](package.json) pins `"rollup": "npm:@rollup/wasm-node@^4.35.0"` via `overrides` so Vite builds with WebAssembly Rollup instead of a native `.node` addon blocked by Windows Application Control policies.

## Frontend Architecture

- `src/api/` — Centralized typed `fetch` wrappers (`client.ts`, `system.ts`, `zones.ts`, `simulations.ts`, `rankings.ts`, `recommendations.ts`, `uncertainty.ts`, `geojson.ts`).
- `src/types/api.ts` — TypeScript contracts matching the FastAPI Pydantic response schemas.
- `src/hooks/useHeatAfterContext.tsx` — Application state provider loading `/`, `/health`, `/metadata`, `/zones`, `/risk/rankings`, `/map/geojson`, and maintaining active scenario & browser session history.
- `src/components/maps/HyderabadMap3D.tsx` — Interactive 3D MapLibre + Deck.gl Hyderabad locality visualization.
- `src/components/charts/AnalyticsCharts.tsx` — Responsive SVG analytical charts (ranking decomposition, grouped sector stress, baseline-vs-scenario shifts, uncertainty bands).
- `src/pages/` — 8 lazy-loaded pages:
  - `OverviewPage.tsx` (`/`)
  - `HeatMapPage.tsx` (`/map`)
  - `SimulationsPage.tsx` (`/simulate`)
  - `CascadePage.tsx` (`/cascade`)
  - `RiskAnalysisPage.tsx` (`/risk`)
  - `UncertaintyPage.tsx` (`/uncertainty`)
  - `RecommendationsPage.tsx` (`/recommendations`)
  - `AboutPage.tsx` (`/about`)
