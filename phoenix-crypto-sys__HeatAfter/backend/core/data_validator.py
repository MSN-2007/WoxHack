"""Strict validation, JSON/CSV parity checking, coordinate checks, and data-quality audit."""

from datetime import datetime, timezone
import json
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from backend.config import METADATA_DATA_DIR, RAW_DATA_DIR, settings
from backend.core.data_loader import load_zones_csv_rows, load_zones_json, make_zone_slug


REQUIRED_FIELDS = (
    "rank",
    "zone",
    "temp_c",
    "power_stress",
    "water_stress",
    "transport_stress",
    "hospital_stress",
    "cascade_strength",
    "risk_direct",
    "risk_score",
    "lat",
    "lng",
)

BOUNDED_STRESS_FIELDS = (
    "power_stress",
    "water_stress",
    "transport_stress",
    "hospital_stress",
    "cascade_strength",
    "risk_direct",
    "risk_score",
)


class DataValidationError(ValueError):
    """Raised when canonical or candidate input datasets fail validation."""


def _is_finite_number(value: Any) -> bool:
    if isinstance(value, bool):
        return False
    try:
        num = float(value)
    except (TypeError, ValueError):
        return False
    return math.isfinite(num)


def validate_zone_records(
    records: List[Dict[str, Any]],
    min_temp_c: float | None = None,
    max_temp_c: float | None = None,
) -> List[Dict[str, Any]]:
    """Validate required fields, types, bounds, coordinates, duplicates, and ranks."""
    if not records:
        raise DataValidationError("Dataset is empty; at least one zone record is required.")

    t_min = settings.provenance.min_temp_c if min_temp_c is None else min_temp_c
    t_max = settings.provenance.max_temp_c if max_temp_c is None else max_temp_c
    lat_min, lat_max = settings.provenance.hyderabad_lat_bounds
    lng_min, lng_max = settings.provenance.hyderabad_lng_bounds

    seen_zones = set()
    seen_slugs = set()
    seen_ranks = set()
    normalized: List[Dict[str, Any]] = []

    for idx, row in enumerate(records):
        missing = [field for field in REQUIRED_FIELDS if field not in row or row[field] in (None, "")]
        if missing:
            raise DataValidationError(f"Record index {idx} missing required fields: {missing}")

        zone_name = str(row["zone"]).strip()
        if not zone_name:
            raise DataValidationError(f"Record index {idx} has an empty zone name.")
        if zone_name in seen_zones:
            raise DataValidationError(f"Duplicate zone detected: '{zone_name}'")
        seen_zones.add(zone_name)

        slug = make_zone_slug(zone_name)
        if slug in seen_slugs:
            raise DataValidationError(f"Duplicate zone slug '{slug}' derived from '{zone_name}'")
        seen_slugs.add(slug)

        if isinstance(row["rank"], bool):
            raise DataValidationError(f"Invalid boolean rank in zone '{zone_name}'")
        try:
            rank_val = int(row["rank"])
            if float(row["rank"]) != float(rank_val):
                raise ValueError
        except (TypeError, ValueError) as exc:
            raise DataValidationError(f"Rank must be an integer for zone '{zone_name}': {row['rank']}") from exc
        if rank_val < 1:
            raise DataValidationError(f"Rank must be >= 1 for zone '{zone_name}': {rank_val}")
        if rank_val in seen_ranks:
            raise DataValidationError(f"Duplicate rank {rank_val} detected at zone '{zone_name}'")
        seen_ranks.add(rank_val)

        if not _is_finite_number(row["temp_c"]):
            raise DataValidationError(f"Non-numeric temp_c for zone '{zone_name}': {row['temp_c']}")
        temp_c = float(row["temp_c"])
        if not (t_min <= temp_c <= t_max):
            raise DataValidationError(
                f"temp_c={temp_c} for zone '{zone_name}' outside sanity bounds [{t_min}, {t_max}]"
            )

        if not _is_finite_number(row["lat"]) or not _is_finite_number(row["lng"]):
            raise DataValidationError(f"Non-numeric lat/lng coordinates for zone '{zone_name}'")
        lat = float(row["lat"])
        lng = float(row["lng"])
        if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lng <= 180.0):
            raise DataValidationError(f"Invalid WGS84 coordinates ({lat}, {lng}) for zone '{zone_name}'")
        if not (lat_min <= lat <= lat_max) or not (lng_min <= lng <= lng_max):
            raise DataValidationError(
                f"Coordinates ({lat}, {lng}) for zone '{zone_name}' outside Hyderabad bounding box "
                f"lat=[{lat_min}, {lat_max}], lng=[{lng_min}, {lng_max}]"
            )

        cleaned: Dict[str, Any] = {
            "zone_slug": slug,
            "rank": rank_val,
            "zone": zone_name,
            "temp_c": temp_c,
            "lat": lat,
            "lng": lng,
        }

        for field in BOUNDED_STRESS_FIELDS:
            val = row[field]
            if not _is_finite_number(val):
                raise DataValidationError(f"Non-numeric {field} for zone '{zone_name}': {val}")
            fval = float(val)
            if not (0.0 <= fval <= 1.0):
                raise DataValidationError(
                    f"{field}={fval} for zone '{zone_name}' must be within [0.0, 1.0]"
                )
            cleaned[field] = fval

        normalized.append(cleaned)

    expected_ranks = set(range(1, len(records) + 1))
    if seen_ranks != expected_ranks:
        raise DataValidationError(
            f"Inconsistent ranks: expected contiguous 1..{len(records)}, got {sorted(seen_ranks)}"
        )

    return normalized


def check_json_csv_consistency(
    json_records: List[Dict[str, Any]],
    csv_rows: List[Dict[str, Any]],
) -> List[str]:
    """Compare JSON records against CSV rows and return any mismatch descriptions."""
    mismatches: List[str] = []
    if len(json_records) != len(csv_rows):
        mismatches.append(f"Row count mismatch: JSON={len(json_records)}, CSV={len(csv_rows)}")
        return mismatches

    for idx, (jrow, crow) in enumerate(zip(json_records, csv_rows)):
        if list(crow.keys()) != list(REQUIRED_FIELDS):
            mismatches.append(f"CSV header order mismatch at row {idx}: {list(crow.keys())}")
            break
        for field in REQUIRED_FIELDS:
            jval = jrow.get(field)
            cval = crow.get(field)
            if field == "zone":
                if str(jval).strip() != str(cval).strip():
                    mismatches.append(f"Row {idx} zone mismatch: JSON={jval!r} vs CSV={cval!r}")
            elif field == "rank":
                if int(jval) != int(cval):
                    mismatches.append(f"Row {idx} rank mismatch: JSON={jval} vs CSV={cval}")
            else:
                if abs(float(jval) - float(cval)) > 1e-9:
                    mismatches.append(f"Row {idx} {field} mismatch: JSON={jval} vs CSV={cval}")

    return mismatches


def audit_canonical_dataset(
    json_path: Optional[Path] = None,
    csv_path: Optional[Path] = None,
    write_report: bool = True,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Load, validate, audit formulas and coordinates, and build a data quality report."""
    j_path = json_path or (RAW_DATA_DIR / "zones.json")
    c_path = csv_path or (RAW_DATA_DIR / "zones.csv")

    json_records = load_zones_json(j_path)
    csv_rows = load_zones_csv_rows(c_path)

    validated = validate_zone_records(json_records)
    validate_zone_records(csv_rows)

    parity_issues = check_json_csv_consistency(json_records, csv_rows)
    if parity_issues:
        raise DataValidationError(f"JSON/CSV consistency check failed: {parity_issues}")

    rounding_notes: List[Dict[str, Any]] = []
    tied_risk_scores: Dict[float, List[str]] = {}
    zero_cascade_zones: List[str] = []

    for row in validated:
        exact_direct = (
            row["power_stress"]
            + row["water_stress"]
            + row["transport_stress"]
            + row["hospital_stress"]
        ) / 4.0
        exact_score_unrounded = exact_direct + 0.1 * row["cascade_strength"]
        exact_score_from_stored = row["risk_direct"] + 0.1 * row["cascade_strength"]

        direct_delta = round(row["risk_direct"] - exact_direct, 4)
        score_delta_unrounded = round(row["risk_score"] - exact_score_unrounded, 4)
        score_delta_stored = round(row["risk_score"] - exact_score_from_stored, 4)

        if abs(direct_delta) > 0.0051 or abs(score_delta_unrounded) > 0.0051 or abs(score_delta_stored) > 0.0051:
            rounding_notes.append(
                {
                    "zone": row["zone"],
                    "rank": row["rank"],
                    "stored_risk_direct": row["risk_direct"],
                    "exact_risk_direct": round(exact_direct, 4),
                    "stored_risk_score": row["risk_score"],
                    "exact_risk_score_from_unrounded": round(exact_score_unrounded, 4),
                    "exact_risk_score_from_stored_direct": round(exact_score_from_stored, 4),
                    "note": (
                        "Canonical values reflect half-up 2-decimal rounding from full-precision "
                        "intermediate risk_direct."
                    ),
                }
            )

        tied_risk_scores.setdefault(row["risk_score"], []).append(row["zone"])
        if row["cascade_strength"] == 0.0:
            zero_cascade_zones.append(row["zone"])

    ties = {str(score): zones for score, zones in tied_risk_scores.items() if len(zones) > 1}
    now_iso = datetime.now(timezone.utc).isoformat()

    report: Dict[str, Any] = {
        "generated_at": now_iso,
        "dataset_name": settings.provenance.dataset_name,
        "dataset_version": settings.provenance.dataset_version,
        "data_status": settings.provenance.data_status,
        "confidence": settings.provenance.confidence,
        "source_note": settings.provenance.source_note,
        "temperature_disclaimer": settings.provenance.temperature_disclaimer,
        "coordinate_disclaimer": settings.provenance.coordinate_disclaimer,
        "documentation_corrections": [
            "Upstream raw README.md describes the dataset as 'Verified 14-zone dataset'; "
            "HeatAfter documentation corrects this to 'Synthetic/Hybrid Hyderabad Demonstration Dataset'."
        ],
        "record_count": len(validated),
        "json_csv_parity": "exact_match" if not parity_issues else "mismatch",
        "parity_issues": parity_issues,
        "coordinate_summary": {
            "lat_min": min(r["lat"] for r in validated),
            "lat_max": max(r["lat"] for r in validated),
            "lng_min": min(r["lng"] for r in validated),
            "lng_max": max(r["lng"] for r in validated),
            "geometry_type": "locality_anchor_point_only",
        },
        "formula_observations": {
            "risk_direct_formula": "(power_stress + water_stress + transport_stress + hospital_stress) / 4",
            "risk_score_formula": "risk_direct + (0.1 * cascade_strength)",
            "rounding_convention": (
                "Starter values match full-precision calculation followed by round-half-up to 2 decimals "
                "(Charminar / Old City and LB Nagar at 0.625 -> 0.63; Uppal unrounded 0.6335 -> 0.63)."
            ),
            "notable_rounding_differences": rounding_notes,
            "tied_risk_scores": ties,
            "zones_with_zero_baseline_cascade": zero_cascade_zones,
            "temp_c_note": (
                "Baseline risk_direct in the starter dataset does not include temp_c directly; "
                "dynamic what-if scenario modeling introduces explicit sector temperature sensitivities."
            ),
        },
    }

    if write_report:
        METADATA_DATA_DIR.mkdir(parents=True, exist_ok=True)
        report_path = METADATA_DATA_DIR / "data_quality_report.json"
        with report_path.open("w", encoding="utf-8") as f:
            json.dump(report, f, indent=2)

    return validated, report
