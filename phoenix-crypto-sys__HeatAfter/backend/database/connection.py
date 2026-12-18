"""SQLAlchemy database engine and session management (SQLite default, MySQL-ready)."""

from typing import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from backend.config import PROCESSED_DATA_DIR, settings


class Base(DeclarativeBase):
    """Declarative base class for all HeatAfter ORM models."""


def create_db_engine(database_url: str | None = None):
    """Create a SQLAlchemy engine configured for SQLite or MySQL."""
    url = database_url or settings.database_url
    connect_args = {}
    if url.startswith("sqlite"):
        PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)
        connect_args = {"check_same_thread": False}
    return create_engine(
        url,
        connect_args=connect_args,
        pool_pre_ping=True,
        future=True,
    )


engine = create_db_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
