from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field


class AppSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------- Resume analysis: Member 1 ----------

class Project(AppSchema):
    name: str
    description: str
    technologies: list[str] = Field(default_factory=list)


class Experience(AppSchema):
    role: str
    organisation: str | None = None
    description: str
    duration: str | None = None


class CandidateProfile(AppSchema):
    candidate_name: str | None = None
    professional_summary: str | None = None
    skills: list[str] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)
    experience: list[Experience] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)


# ---------- Interview planning: Member 1 ----------

class InterviewTopic(AppSchema):
    name: str
    objective: str
    priority: Literal["high", "medium", "low"]
    initial_difficulty: Literal["easy", "medium", "hard"]

class InterviewPlan(AppSchema):
    job_role: str
    job_description_summary: str
    required_skills: list[str] = Field(default_factory=list)
    topics: list[InterviewTopic] = Field(default_factory=list)



# ---------- Adaptive interview: Member 3 ----------

class InterviewTurn(AppSchema):
    turn_number: int = Field(ge=1)
    question_id: str = Field(default_factory=lambda: str(uuid4()))
    parent_question_id: str | None = None

    topic: str
    question: str
    question_type: Literal["main", "follow_up"]
    difficulty: Literal["easy", "medium", "hard"]
    response_status: Literal["pending", "answered", "timed_out"] = "pending"
    response_time_limit_seconds: int = Field(default=120, gt=0)
    response_duration_seconds: float | None = Field(default=None, ge=0)

    answer: str | None = None
    asked_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
    answered_at: datetime | None = None


class InterviewSession(AppSchema):
    session_id: str = Field(default_factory=lambda: str(uuid4()))
    job_role: str
    duration_minutes: Literal[10, 20, 30]

    started_at: datetime | None = None
    completed_at: datetime | None = None

    status: Literal[
        "not_started",
        "in_progress",
        "completed"
    ] = "not_started"

    turns: list[InterviewTurn] = Field(default_factory=list)


# ---------- Evaluation: Member 2 ----------

class TurnEvaluation(AppSchema):
    question_id: str
    score: float = Field(ge=0, le=100)
    feedback: str
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)


class EvaluationResult(AppSchema):
    session_id: str
    overall_score: float = Field(ge=0, le=100)
    summary: str
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    turn_evaluations: list[TurnEvaluation] = Field(default_factory=list)
    preparation_plan: list[str] = Field(default_factory=list)
