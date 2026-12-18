# HeatAfter REST API & Frontend Integration Guide (v2)

Base URL (local development): `http://127.0.0.1:8000`  
Swagger UI: `http://127.0.0.1:8000/docs`

Intended frontend stack: **MapLibre GL JS + Deck.gl** (or optional Google Photorealistic 3D Tiles + Deck.gl). The backend exposes map-technology-independent JSON and RFC 7946 Point GeoJSON.

---

## Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Service discovery & endpoint index |
| `GET` | `/health` | DB readiness & zone count (`14`) |
| `GET` | `/zones` | All 14 zones with `lat`, `lng`, baseline stresses, and provenance |
| `GET` | `/zones/{zone_id}` | Single zone by slug (`dilsukhnagar`), name, or rank (`1`–`14`) |
| `GET` | `/risk/rankings` | Ranked zones with `risk_direct`, `cascade_contribution`, `rank_change` |
| `GET` | `/recommendations` | Zone-level priority actions & disclaimers |
| `GET` | `/metadata` | Dataset provenance, disclaimers, units, and model assumptions |
| `GET` | `/map/geojson` | GeoJSON `Point` FeatureCollection + `cascade_connections` |
| `POST` | `/simulate` | Run conditional what-if heat + infrastructure disruption scenario |
| `POST` | `/simulate/uncertainty` | Run scenario across `LOW`, `CENTRAL`, and `HIGH` assumption profiles |

---

## Sample `POST /simulate` Request & Response

**Request:**
```json
{
  "scenario": "45C",
  "grid_capacity_reduction_pct": 20,
  "water_disruption_input": 0.1,
  "transport_disruption_input": 0.0,
  "zone_ids": ["dilsukhnagar"],
  "assumption_profile": "CENTRAL",
  "persist": true
}
```

**Sample Response (abbreviated):**
```json
{
  "run_id": 1,
  "input_scenario": {
    "scenario_name": "45C",
    "assumption_profile": "CENTRAL",
    "target_temp_c": 45.0,
    "grid_capacity_reduction_pct": 20.0,
    "water_disruption_input": 0.1,
    "transport_disruption_input": 0.0,
    "selected_zones": ["dilsukhnagar"]
  },
  "zone_count": 1,
  "critical_infrastructure_sectors": ["electricity", "water", "transportation", "healthcare"],
  "data_status": "synthetic_hybrid_scenario_input",
  "results": [
    {
      "zone_slug": "dilsukhnagar",
      "zone": "Dilsukhnagar",
      "lat": 17.368784,
      "lng": 78.524652,
      "baseline_rank": 1,
      "effective_temp_c": 45.0,
      "heat_intensity": 0.6667,
      "baseline_stress": { "power_stress": 0.64, "water_stress": 0.62, "transport_stress": 0.73, "hospital_stress": 0.75 },
      "final_stress": { "power_stress": 0.7204, "water_stress": 0.6844, "transport_stress": 0.7615, "hospital_stress": 0.7859 },
      "cascade": {
        "effective_cascade_strength": 0.1972,
        "dependency_chain_explanation": "Topological cascade (Heat/Grid -> Power [+0.080] -> Water [+0.010] & Transport [+0.004] -> Healthcare [+0.009])..."
      },
      "risk": {
        "scenario_rank": 1,
        "rank_change": 0,
        "risk_direct": 0.738,
        "cascade_contribution": 0.0197,
        "risk_score": 0.7578,
        "risk_level": "critical",
        "color_rgb": [220, 38, 38]
      }
    }
  ]
}
```

---

## Sample `GET /map/geojson?target_temp_c=45&grid_capacity_reduction_pct=20` Response

```json
{
  "type": "FeatureCollection",
  "metadata": {
    "data_status": "synthetic_hybrid_scenario_input",
    "coordinate_disclaimer": "Supplied lat/lng coordinates are locality map anchors for point/heatmap rendering, not surveyed administrative ward or zone polygon boundaries.",
    "feature_count": 14
  },
  "features": [
    {
      "type": "Feature",
      "id": "dilsukhnagar",
      "geometry": { "type": "Point", "coordinates": [78.524652, 17.368784] },
      "properties": {
        "zone_slug": "dilsukhnagar",
        "zone": "Dilsukhnagar",
        "scenario_rank": 1,
        "rank_change": 0,
        "effective_temp_c": 45.0,
        "heat_intensity": 0.6667,
        "power_stress": 0.7204,
        "water_stress": 0.6844,
        "transport_stress": 0.7615,
        "hospital_stress": 0.7859,
        "risk_score": 0.7578,
        "risk_level": "critical",
        "color_rgb": [220, 38, 38],
        "extrusion_height_m": 909.4,
        "geometry_disclaimer": "locality_anchor_point_not_surveyed_polygon"
      }
    }
  ],
  "cascade_connections": [
    {
      "zone_slug": "dilsukhnagar",
      "zone": "Dilsukhnagar",
      "anchor_coordinates": [78.524652, 17.368784],
      "from_sector": "power",
      "to_sector": "water",
      "added_stress": 0.009686
    }
  ]
}
```

---

## MapLibre GL JS + Deck.gl Integration Snippet

```js
const API_BASE = "http://127.0.0.1:8000";

export async function loadScenarioGeoJSON(targetTempC = 45, gridReductionPct = 20) {
  const url = `${API_BASE}/map/geojson?target_temp_c=${targetTempC}&grid_capacity_reduction_pct=${gridReductionPct}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function runUncertaintyAnalysis(payload) {
  const res = await fetch(`${API_BASE}/simulate/uncertainty`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
```
