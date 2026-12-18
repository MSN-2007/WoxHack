# Data Dictionary (v2)

## 1. Canonical Zone Fields (`zones.json` / `zones.csv` & `zones` table)

| Field | Type | Range / Format | Origin Classification | Description |
| :--- | :--- | :--- | :--- | :--- |
| `zone_slug` | `string` | URL-safe slug (`dilsukhnagar`) | Derived identifier | Stable identifier derived from `zone` |
| `rank` | `integer` | `1..14` | Supplied synthetic data | Baseline rank in starter v2 dataset |
| `name` (`zone`) | `string` | Unique non-empty string | Supplied synthetic data | Hyderabad locality / corridor name |
| `temp_c` | `float` | `[20.0, 60.0]` °C | Supplied synthetic data | Scenario reference temperature (NOT air temp or LST) |
| `lat` | `float` | `[16.8, 18.0]` (WGS84) | Supplied synthetic data | Locality map anchor latitude (NOT polygon boundary) |
| `lng` | `float` | `[77.8, 79.0]` (WGS84) | Supplied synthetic data | Locality map anchor longitude (NOT polygon boundary) |
| `power_stress` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Baseline normalized electricity stress |
| `water_stress` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Baseline normalized water stress |
| `transport_stress` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Baseline normalized transportation stress |
| `hospital_stress` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Baseline normalized healthcare stress |
| `cascade_strength` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Baseline cascading spillover indicator |
| `risk_direct` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Direct unweighted sector stress average |
| `risk_score` | `float` | `[0.0, 1.0]` | Supplied synthetic data | Composite risk score |

## 2. Scenario-Generated & Model Assumption Outputs

| Field | Origin Classification | Description |
| :--- | :--- | :--- |
| `direct_heat_stress` | Scenario-generated | Sector stress delta induced by temperature increase alone |
| `disruption_shock_delta` | Scenario-generated | Direct shock from user's grid reduction / water / transport disruption inputs |
| `additional_cascade_stress` | Scenario-generated | Indirect stress added via DAG dependencies (`power -> water, transport -> hospital`) |
| `final_stress` | Scenario-generated | Bounded `[0, 1]` stress (`baseline + direct + cascade`) |
| `rank_change` | Scenario-generated | `baseline_rank - scenario_rank` (`+` = higher risk priority than baseline) |
| `risk_range`, `rank_spread` | Scenario-generated | Sensitivity spread across `LOW`, `CENTRAL`, and `HIGH` assumption profiles |
| `heat_intensity` | Scenario-generated | Normalized `[0, 1]` temperature intensity for heatmap layers (`(T - 35) / 15`) |
| `extrusion_height_m`, `color_rgb` | Scenario-generated | Deck.gl 3D extrusion height (`risk_score * 1200`) and risk RGB color |
