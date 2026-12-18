
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import aiosqlite

from .database import get_db
from .auth import require_role

router = APIRouter(prefix="/api/patients", tags=["Patients"])


class PatientCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    age: int = Field(gt=0, le=120)
    gender: str
    contact: str | None = None


@router.post("/")
async def register_patient(
    patient: PatientCreate,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RECEPTIONIST"))
):
    if patient.gender not in ["Male", "Female", "Other"]:
        raise HTTPException(status_code=400, detail="Invalid gender")

    cursor = await db.execute(
        """
        INSERT INTO patients (name, age, gender, contact)
        VALUES (?, ?, ?, ?)
        """,
        (patient.name, patient.age, patient.gender, patient.contact)
    )

    await db.commit()

    return {
        "message": "Patient registered successfully",
        "patient_id": cursor.lastrowid
    }


@router.get("/")
async def list_patients(
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RECEPTIONIST"))
):
    cursor = await db.execute(
        "SELECT * FROM patients ORDER BY created_at DESC"
    )

    patients = await cursor.fetchall()
    return [dict(patient) for patient in patients]


@router.get("/{patient_id}")
async def get_patient(
    patient_id: int,
    db: aiosqlite.Connection = Depends(get_db),
    current_user: dict = Depends(require_role("RECEPTIONIST"))
):
    cursor = await db.execute(
        "SELECT * FROM patients WHERE id = ?",
        (patient_id,)
    )

    patient = await cursor.fetchone()

    if patient is None:
        raise HTTPException(status_code=404, detail="Patient not found")

    return dict(patient)
