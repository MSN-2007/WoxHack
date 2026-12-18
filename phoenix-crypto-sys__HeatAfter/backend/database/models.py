"""SQLAlchemy ORM models compatible with both SQLite and MySQL."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database.connection import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DatasetMetadata(Base):
    """Tracks ingested dataset versions, provenance, and quality audit results."""

    __tablename__ = "dataset_metadata"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_name: Mapped[str] = mapped_column(String(160), nullable=False)
    dataset_version: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    data_status: Mapped[str] = mapped_column(String(64), nullable=False)
    confidence: Mapped[str] = mapped_column(String(64), nullable=False)
    source_note: Mapped[str] = mapped_column(Text, nullable=False)
    record_count: Mapped[int] = mapped_column(Integer, nullable=False)
    quality_summary_json: Mapped[str] = mapped_column(Text, nullable=False)
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class Zone(Base):
    """Canonical zone record with v2 locality anchor coordinates and provenance."""

    __tablename__ = "zones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    zone_slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True, index=True)
    rank: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    power_stress: Mapped[float] = mapped_column(Float, nullable=False)
    water_stress: Mapped[float] = mapped_column(Float, nullable=False)
    transport_stress: Mapped[float] = mapped_column(Float, nullable=False)
    hospital_stress: Mapped[float] = mapped_column(Float, nullable=False)
    cascade_strength: Mapped[float] = mapped_column(Float, nullable=False)
    risk_direct: Mapped[float] = mapped_column(Float, nullable=False)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    data_status: Mapped[str] = mapped_column(String(64), nullable=False)
    confidence: Mapped[str] = mapped_column(String(64), nullable=False)
    source_note: Mapped[str] = mapped_column(Text, nullable=False)
    dataset_version: Mapped[str] = mapped_column(String(64), nullable=False)
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class SimulationRun(Base):
    """Stores what-if scenario inputs, assumption profile, and configuration snapshot."""

    __tablename__ = "simulation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scenario_name: Mapped[str] = mapped_column(String(160), nullable=False)
    assumption_profile: Mapped[str] = mapped_column(String(32), nullable=False, default="CENTRAL")
    target_temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    delta_temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    grid_capacity_reduction_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    water_disruption_input: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    transport_disruption_input: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    target_zones_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    config_snapshot_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    results: Mapped[list["SimulationResult"]] = relationship(
        back_populates="run", cascade="all, delete-orphan"
    )
    recommendations: Mapped[list["RecommendationRecord"]] = relationship(
        back_populates="run", cascade="all, delete-orphan"
    )


class SimulationResult(Base):
    """Per-zone simulation output tied to a SimulationRun."""

    __tablename__ = "simulation_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("simulation_runs.id"), nullable=False, index=True)
    zone_slug: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    effective_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    power_stress: Mapped[float] = mapped_column(Float, nullable=False)
    water_stress: Mapped[float] = mapped_column(Float, nullable=False)
    transport_stress: Mapped[float] = mapped_column(Float, nullable=False)
    hospital_stress: Mapped[float] = mapped_column(Float, nullable=False)
    cascade_strength: Mapped[float] = mapped_column(Float, nullable=False)
    risk_direct: Mapped[float] = mapped_column(Float, nullable=False)
    cascade_contribution: Mapped[float] = mapped_column(Float, nullable=False)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    scenario_rank: Mapped[int] = mapped_column(Integer, nullable=False)
    rank_change: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    risk_level: Mapped[str] = mapped_column(String(32), nullable=False)
    explanation_json: Mapped[str] = mapped_column(Text, nullable=False)

    run: Mapped["SimulationRun"] = relationship(back_populates="results")


class RecommendationRecord(Base):
    """Generated priority recommendations linked to a SimulationRun."""

    __tablename__ = "recommendations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("simulation_runs.id"), nullable=False, index=True)
    zone_slug: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    zone_name: Mapped[str] = mapped_column(String(120), nullable=False)
    priority: Mapped[str] = mapped_column(String(32), nullable=False)
    triggering_factors_json: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_actions_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    run: Mapped["SimulationRun"] = relationship(back_populates="recommendations")
