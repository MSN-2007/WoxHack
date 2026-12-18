"""End-to-end REST API tests covering all v2 endpoints, GeoJSON, and uncertainty."""

from fastapi.testclient import TestClient


def test_root_health_and_metadata(client: TestClient) -> None:
    r_root = client.get("/")
    assert r_root.status_code == 200
    body = r_root.json()
    assert body["pilot_city"] == "Hyderabad, Telangana, India"
    assert "/map/geojson" in body["endpoints"].values()
    assert "/simulate/uncertainty" in body["endpoints"].values()

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["zones_loaded"] == 14

    r_meta = client.get("/metadata")
    assert r_meta.status_code == 200
    meta = r_meta.json()
    assert meta["dataset_version"] == "2.0.0-starter-hybrid"
    assert "uncertainty_profiles" in meta
    assert "coordinate_disclaimer" in meta


def test_zones_endpoints_include_coordinates(client: TestClient) -> None:
    r_list = client.get("/zones")
    assert r_list.status_code == 200
    data = r_list.json()
    assert data["count"] == 14
    assert "lat" in data["zones"][0] and "lng" in data["zones"][0]

    r_slug = client.get("/zones/dilsukhnagar")
    assert r_slug.status_code == 200
    assert r_slug.json()["lat"] == 17.368784

    r_rank = client.get("/zones/5")
    assert r_rank.status_code == 200
    assert r_rank.json()["name"] == "HITEC City"

    assert client.get("/zones/does-not-exist").status_code == 404


def test_risk_rankings_recommendations_and_geojson(client: TestClient) -> None:
    r_rank = client.get("/risk/rankings?target_temp_c=45&grid_capacity_reduction_pct=20")
    assert r_rank.status_code == 200
    assert r_rank.json()["count"] == 14

    r_rec = client.get("/recommendations?target_temp_c=45&grid_capacity_reduction_pct=10")
    assert r_rec.status_code == 200
    assert r_rec.json()["count"] == 14

    r_geo = client.get("/map/geojson?target_temp_c=47&grid_capacity_reduction_pct=20")
    assert r_geo.status_code == 200
    gj = r_geo.json()
    assert gj["type"] == "FeatureCollection"
    assert len(gj["features"]) == 14
    assert gj["features"][0]["geometry"]["type"] == "Point"
    assert len(gj["cascade_connections"]) > 0


def test_simulate_scenarios_and_uncertainty_endpoints(client: TestClient) -> None:
    for payload in [
        {"scenario": "baseline"},
        {"scenario": "43C"},
        {"scenario": "45C", "grid_capacity_reduction_pct": 10},
        {"scenario": "47C", "grid_capacity_reduction_pct": 30, "water_disruption_input": 0.2},
        {"target_temp_c": 44.2, "grid_capacity_reduction_pct": 15, "transport_disruption_input": 0.25},
        {"delta_temp_c": 2.0, "zone_ids": ["dilsukhnagar", "uppal"], "assumption_profile": "HIGH"},
    ]:
        resp = client.post("/simulate", json=payload)
        assert resp.status_code == 200
        assert resp.json()["run_id"] is not None

    r_unc = client.post(
        "/simulate/uncertainty",
        json={"scenario": "45C", "grid_capacity_reduction_pct": 20},
    )
    assert r_unc.status_code == 200
    unc = r_unc.json()
    assert len(unc["zone_uncertainty"]) == 14
    assert set(unc["profile_runs"].keys()) == {"LOW", "CENTRAL", "HIGH"}

    assert client.post("/simulate", json={"target_temp_c": 45, "delta_temp_c": 2}).status_code == 422
    assert client.post("/simulate", json={"scenario": "invalid"}).status_code == 422
    assert client.post("/simulate", json={"zone_id": "missing"}).status_code == 404
