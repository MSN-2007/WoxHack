# HeatAfter — Hyderabad Starter Dataset

Verified 14-zone dataset (including `lat` and `lng` coordinates) for **WoxHack Problem Statement 8.3 (HeatAfter: Predicting the Chain Reaction of Extreme Heat)**.

## Files Included
- `zones.json` — Ready-to-import JSON array for Next.js / React frontend state and 3D map layers.
- `zones.csv` — Same dataset in CSV format for Excel, Sheets, or Python inspection.
- `README.md` — Formulas, fields, and integration instructions.

## Scoring Formulas
All values are transparently calculated and rounded to 2 decimal places:

- **`risk_direct`** = `(power_stress + water_stress + transport_stress + hospital_stress) / 4`
- **`risk_score`** = `risk_direct + (0.1 * cascade_strength)`

## Key Fields
- `rank`, `zone`, `temp_c` — Zone ranking, name, and baseline temperature (°C).
- `power_stress`, `water_stress`, `transport_stress`, `hospital_stress` — Normalized stress scores (0–1).
- `cascade_strength` — Non-zero tipping-point spillover indicator (`0.0`–`0.21`).
- `risk_direct`, `risk_score` — Direct average stress and cascade-adjusted vulnerability score.
- `lat`, `lng` — Landmark coordinates for anchoring 3D map heatmaps and markers.

## Quick Next.js Integration
1. Drop `zones.json` into `src/data/zones.json`.
2. Import it directly in any client or server component:
   ```ts
   import zonesData from "@/data/zones.json";
   ```
3. Use `useState(zonesData)` to power your live "What-If" heatwave / power-outage cascade simulator and Mapbox/Deck.gl layers.
