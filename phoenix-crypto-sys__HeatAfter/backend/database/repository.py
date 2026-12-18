"""Database repository, initialization, and canonical v2 seeding logic."""

from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import settings
from backend.core.data_validator import audit_canonical_dataset
from backend.database.connection import Base, SessionLocal, engine
from backend.database.models import (
    DatasetMetadata,
    RecommendationRecord,
    SimulationResult,
    SimulationRun,
    Zone,
)


def init_db(target_engine=None) -> None:
    """Create all database tables if they do not exist."""
    Base.metadata.create_all(bind=target_engine or engine)


def seed_initial_data(db: Session, write_report: bool = True) -> Dict[str, Any]:
    """Validate canonical v2 starter dataset and seed database idempotently."""
    validated_zones, quality_report = audit_canonical_dataset(write_report=write_report)
    now = datetime.now(timezone.utc)

    existing_meta = db.execute(
        select(DatasetMetadata).where(
            DatasetMetadata.dataset_version == settings.provenance.dataset_version
        )
    ).scalar_one_or_none()

    if existing_meta is None:
        meta = DatasetMetadata(
            dataset_name=settings.provenance.dataset_name,
            dataset_version=settings.provenance.dataset_version,
            data_status=settings.provenance.data_status,
            confidence=settings.provenance.confidence,
            source_note=settings.provenance.source_note,
            record_count=len(validated_zones),
            quality_summary_json=json.dumps(quality_report),
            last_updated=now,
        )
        db.add(meta)
    else:
        existing_meta.quality_summary_json = json.dumps(quality_report)
        existing_meta.record_count = len(validated_zones)
        existing_meta.last_updated = now

    existing_zones = {
        z.zone_slug: z for z in db.execute(select(Zone)).scalars().all()
    }

    inserted = 0
    for row in validated_zones:
        slug = row["zone_slug"]
        if slug not in existing_zones:
            db.add(
                Zone(
                    zone_slug=slug,
                    rank=row["rank"],
                    name=row["zone"],
                    temp_c=row["temp_c"],
                    lat=row["lat"],
                    lng=row["lng"],
                    power_stress=row["power_stress"],
                    water_stress=row["water_stress"],
                    transport_stress=row["transport_stress"],
                    hospital_stress=row["hospital_stress"],
                    cascade_strength=row["cascade_strength"],
                    risk_direct=row["risk_direct"],
                    risk_score=row["risk_score"],
                    data_status=settings.provenance.data_status,
                    confidence=settings.provenance.confidence,
                    source_note=settings.provenance.source_note,
                    dataset_version=settings.provenance.dataset_version,
                    last_updated=now,
                )
            )
            inserted += 1

    db.commit()
    return {
        "seeded_zones": inserted,
        "total_zones": len(validated_zones),
        "dataset_version": settings.provenance.dataset_version,
    }


def list_zones(db: Session) -> List[Zone]:
    """Return all zones ordered by canonical rank."""
    return list(db.execute(select(Zone).order_by(Zone.rank.asc())).scalars().all())


def get_zone_by_identifier(db: Session, identifier: str) -> Optional[Zone]:
    """Look up a zone by slug, exact name (case-insensitive), or integer rank."""
    cleaned = identifier.strip()
    if cleaned.isdigit():
        by_rank = db.execute(select(Zone).where(Zone.rank == int(cleaned))).scalar_one_or_none()
        if by_rank is not None:
            return by_rank

    by_slug = db.execute(select(Zone).where(Zone.zone_slug == cleaned.lower())).scalar_one_or_none()
    if by_slug is not None:
        return by_slug

    for zone in list_zones(db):
        if zone.name.lower() == cleaned.lower():
            return zone
    return None


def get_zones_by_identifiers(db: Session, identifiers: List[str]) -> List[Zone]:
    """Resolve a list of zone identifiers cleanly, preserving unique zones."""
    resolved: List[Zone] = []
    seen = set()
    for ident in identifiers:
        zone = get_zone_by_identifier(db, ident)
        if zone is None:
            raise LookupError(f"Zone '{ident}' was not found.")
        if zone.zone_slug not in seen:
            seen.add(zone.zone_slug)
            resolved.append(zone)
    return resolved


def get_latest_metadata(db: Session) -> Optional[DatasetMetadata]:
    """Return the latest ingested dataset metadata record."""
    return db.execute(
        select(DatasetMetadata).order_by(DatasetMetadata.id.desc())
    ).scalar_one_or_none()


def save_simulation_run(
    db: Session,
    scenario_name: str,
    assumption_profile: str,
    target_temp_c: Optional[float],
    delta_temp_c: Optional[float],
    grid_capacity_reduction_pct: float,
    water_disruption_input: float,
    transport_disruption_input: float,
    target_zone_slugs: Optional[List[str]],
    config_snapshot: Dict[str, Any],
    simulated_items: List[Dict[str, Any]],
    recommendation_items: List[Dict[str, Any]],
) -> SimulationRun:
    """Persist a simulation run, its zone results, and its recommendations."""
    run = SimulationRun(
        scenario_name=scenario_name,
        assumption_profile=assumption_profile,
        target_temp_c=target_temp_c,
        delta_temp_c=delta_temp_c,
        grid_capacity_reduction_pct=grid_capacity_reduction_pct,
        water_disruption_input=water_disruption_input,
        transport_disruption_input=transport_disruption_input,
        target_zones_json=json.dumps(target_zone_slugs) if target_zone_slugs else None,
        config_snapshot_json=json.dumps(config_snapshot),
    )
    db.add(run)
    db.flush()

    for item in simulated_items:
        db.add(
            SimulationResult(
                run_id=run.id,
                zone_slug=item["zone_slug"],
                effective_temp_c=item["effective_temp_c"],
                power_stress=item["final_stress"]["power_stress"],
                water_stress=item["final_stress"]["water_stress"],
                transport_stress=item["final_stress"]["transport_stress"],
                hospital_stress=item["final_stress"]["hospital_stress"],
                cascade_strength=item["cascade"]["effective_cascade_strength"],
                risk_direct=item["risk"]["risk_direct"],
                cascade_contribution=item["risk"]["cascade_contribution"],
                risk_score=item["risk"]["risk_score"],
                scenario_rank=item["risk"]["scenario_rank"],
                rank_change=item["risk"]["rank_change"],
                risk_level=item["risk"]["risk_level"],
                explanation_json=json.dumps(
                    {
                        "dependency_chain_explanation": item["cascade"]["dependency_chain_explanation"],
                        "incoming_dependency_effects": item["cascade"]["incoming_dependency_effects"],
                        "why_ranked": item["risk"]["why_ranked"],
                    }
                ),
            )
        )

    for rec in recommendation_items:
        db.add(
            RecommendationRecord(
                run_id=run.id,
                zone_slug=rec["zone_slug"],
                zone_name=rec["zone"],
                priority=rec["priority"],
                triggering_factors_json=json.dumps(rec["triggering_risk_factors"]),
                explanation=rec["explanation"],
                recommended_actions_json=json.dumps(rec["recommended_actions"]),
            )
        )

    db.commit()
    db.refresh(run)
    return run


def init_and_seed() -> Dict[str, Any]:
    """Convenience helper to initialize schema and seed canonical v2 data."""
    init_db()
    with SessionLocal() as db:
        return seed_initial_data(db)
