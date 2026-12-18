"""Tests for canonical v2 dataset loading, coordinates, validation, parity, and seeding."""

import copy
import pytest
from sqlalchemy.orm import Session

from backend.core.data_loader import load_zones_csv_rows, load_zones_json
from backend.core.data_validator import (
    DataValidationError,
    audit_canonical_dataset,
    check_json_csv_consistency,
    validate_zone_records,
)
from backend.database.repository import get_latest_metadata, list_zones, seed_initial_data


def test_canonical_v2_json_and_csv_load_14_zones_with_coordinates() -> None:
    json_rows = load_zones_json()
    csv_rows = load_zones_csv_rows()
    assert len(json_rows) == 14
    assert len(csv_rows) == 14
    assert check_json_csv_consistency(json_rows, csv_rows) == []
    for row in json_rows:
        assert "lat" in row and "lng" in row
        assert 16.8 <= row["lat"] <= 18.0
        assert 77.8 <= row["lng"] <= 79.0


def test_audit_canonical_v2_dataset_succeeds() -> None:
    validated, report = audit_canonical_dataset(write_report=False)
    assert len(validated) == 14
    assert report["json_csv_parity"] == "exact_match"
    assert report["data_status"] == "synthetic_hybrid_scenario_input"
    assert report["coordinate_summary"]["geometry_type"] == "locality_anchor_point_only"
    assert len(report["documentation_corrections"]) >= 1


def test_invalid_stress_score_rejected() -> None:
    rows = load_zones_json()
    bad = copy.deepcopy(rows)
    bad[0]["power_stress"] = 1.25
    with pytest.raises(DataValidationError, match="power_stress"):
        validate_zone_records(bad)

    bad_neg = copy.deepcopy(rows)
    bad_neg[0]["water_stress"] = -0.1
    with pytest.raises(DataValidationError, match="water_stress"):
        validate_zone_records(bad_neg)


def test_invalid_coordinates_rejected() -> None:
    rows = load_zones_json()
    bad_lat = copy.deepcopy(rows)
    bad_lat[0]["lat"] = 45.0
    with pytest.raises(DataValidationError, match="Hyderabad bounding box"):
        validate_zone_records(bad_lat)


def test_missing_field_rejected() -> None:
    rows = load_zones_json()
    bad = copy.deepcopy(rows)
    del bad[0]["lng"]
    with pytest.raises(DataValidationError, match="missing required fields"):
        validate_zone_records(bad)


def test_duplicate_zone_and_inconsistent_ranks_rejected() -> None:
    rows = load_zones_json()
    dup = copy.deepcopy(rows)
    dup[1]["zone"] = dup[0]["zone"]
    with pytest.raises(DataValidationError, match="Duplicate zone"):
        validate_zone_records(dup)

    bad_rank = copy.deepcopy(rows)
    bad_rank[13]["rank"] = 99
    with pytest.raises(DataValidationError, match="Inconsistent ranks"):
        validate_zone_records(bad_rank)


def test_database_seeding_is_idempotent(db_session: Session) -> None:
    zones = list_zones(db_session)
    assert len(zones) == 14
    assert zones[0].lat == pytest.approx(17.368784)
    assert zones[0].lng == pytest.approx(78.524652)

    meta = get_latest_metadata(db_session)
    assert meta is not None
    assert meta.record_count == 14

    second = seed_initial_data(db_session, write_report=False)
    assert second["seeded_zones"] == 0
    assert len(list_zones(db_session)) == 14
