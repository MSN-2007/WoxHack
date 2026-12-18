from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


Severity = Literal["critical", "high", "medium"]
BugType = Literal["ui", "console", "network", "api_fuzz"]
RiskStatus = Literal["pending", "failed", "passed"]
BugStatus = Literal["open", "fixed"]
RetestStatus = Literal["fixed", "still_failing"]


class WarRoomStartRequest(BaseModel):
    project_name: str
    idea_summary: str
    target_url: Optional[str] = None
    api_spec_url: Optional[str] = None


class Round(BaseModel):
    round: int
    persona: Literal["Red-Teamer", "Systems Architect", "Market Critic"]
    critique: str
    severity: Severity
    source_note: str


class RiskItem(BaseModel):
    id: str
    target: str
    hypothesis: str
    status: RiskStatus


class WarRoomStartResponse(BaseModel):
    session_id: str
    status: str
    hardened_score: int
    rounds: List[Round]
    risk_checklist: List[RiskItem]


class QARunRequest(BaseModel):
    session_id: str
    target_url: str
    risk_checklist: List[str] = Field(default_factory=list)


class Bug(BaseModel):
    id: str
    title: str
    severity: Severity
    type: BugType
    replay_steps: List[str]
    evidence_log: str
    screenshot_path: str
    status: BugStatus


class QARunResponse(BaseModel):
    session_id: str
    hardened_score: int
    discovered_routes: List[str]
    bugs: List[Bug]


class QARetestRequest(BaseModel):
    session_id: str
    bug_id: str


class QARetestResponse(BaseModel):
    bug_id: str
    status: RetestStatus
    hardened_score: int
    evidence_log: str
