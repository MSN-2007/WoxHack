# Data Sources & Provenance (v2)

## 1. Canonical Initial Dataset: Synthetic/Hybrid Hyderabad Demonstration Dataset (`2.0.0-starter-hybrid`)

Replaced v1 (`data/archive_v1/`) with `heatafter-data-v2.zip`, preserved unchanged in:
- [backend/data/raw/zones.json](file:///d:/HeatAfter/backend/data/raw/zones.json)
- [backend/data/raw/zones.csv](file:///d:/HeatAfter/backend/data/raw/zones.csv)
- [data/sample/zones.json](file:///d:/HeatAfter/data/sample/zones.json) & [data/sample/zones.csv](file:///d:/HeatAfter/data/sample/zones.csv)

### Critical Provenance & Corrections

- **Documentation correction:** The upstream `README.md` inside `heatafter-data-v2.zip` calls this a `"Verified 14-zone dataset"`. HeatAfter documentation explicitly corrects this to **"Synthetic/Hybrid Hyderabad Demonstration Dataset"** (`data_status: synthetic_hybrid_scenario_input`, `confidence: low_prototype_scenario`).
- **Temperature disclaimer:** `temp_c` is a hypothetical scenario reference temperature, **not** observed IMD air temperature, satellite Land Surface Temperature (LST), or Urban Heat Island (UHI) intensity.
- **Coordinate disclaimer:** Supplied `lat` and `lng` coordinates (`17.240283`–`17.528609` N, `78.267425`–`78.560495` E) are **locality map anchors** for point/heatmap visualization, **not** surveyed administrative ward polygon boundaries.
- **Missing exposure policy:** Zone-level population exposure and hospital bed capacity are not present in this dataset and are explicitly marked `"unobserved_not_treated_as_zero"`.
- **Audit findings** ([data_quality_report.json](file:///d:/HeatAfter/backend/data/metadata/data_quality_report.json)): Exact 14-row / 12-column parity between `zones.json` and `zones.csv`; stored `risk_direct` and `risk_score` reflect full-precision calculation rounded half-up to 2 decimal places (`Charminar / Old City`, `LB Nagar`, `Uppal` tied at `0.63`).

---

## 2. Candidate Real Datasets for Post-MVP Integration

> **Validation notice:** None of the external datasets below have been retrieved or validated in this MVP. They are cataloged for future ingestion while keeping **air temperature**, **satellite LST**, and **UHI** strictly separated.

| Dataset | Provider | Coverage | Spatial Resolution | Temporal Coverage | Units | Access Method | Licence | Future Integration Role |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Landsat 8/9 C2 L2 LST** | USGS EROS | Global (Hyderabad) | 100 m native TIRS, 30 m output | 2013–present (8–16 day revisit) | Kelvin -> °C **LST** | USGS EarthExplorer / Planetary Computer | Public domain (citation requested) | Surface thermal hotspot & NDVI vegetation contrast |
| **ERA5-Land** | ECMWF / Copernicus CDS | Global land | ~9 km (`0.1° × 0.1°` grid) | 1950–present (hourly/monthly) | K (2m air temp), `m/s`, `m` | Copernicus CDS API | Copernicus Products Licence | Regional **2m air temperature** & heatwave duration |
| **Surface Weather Data** | IMD | India / Hyderabad stations | Station point observations | Historical & daily bulletins | °C (air Tmax/Tmin), % RH | IMD portal / DataSupply | Govt of India / IMD terms | Observed **air temperature** calibration |
| **GHMC Civic & Ward Data** | GHMC / Telangana Open Data | GHMC (~650 sq km) | Ward/circle polygons | Periodic releases | GeoJSON / Shapefile | Telangana Open Data Portal | Government open-data licence | Authoritative ward boundaries & civic infrastructure |
| **WorldPop** | WorldPop | Global / India | ~100 m (3 arc-seconds) | 2000–2020+ | Headcount per grid cell | WorldPop REST API / GeoTIFF | CC BY 4.0 | Population exposure weighting for healthcare & cooling |
| **OpenStreetMap** | OSM Contributors | Global / Hyderabad | Vector geometries | Continuous | Geometry + OSM tags | Overpass API / Geofabrik | ODbL 1.0 | Roads, hospitals, clinics, and power substations |
