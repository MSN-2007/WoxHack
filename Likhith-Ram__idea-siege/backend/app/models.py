from __future__ import annotations

import re
from datetime import datetime, timezone
from enum import StrEnum
from typing import Any
from urllib.parse import urlparse
from uuid import uuid4

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    ValidationInfo,
    computed_field,
    field_validator,
    model_validator,
)
from rapidfuzz import fuzz

from backend.app.config import (
    DEFAULT_BREAK_SCORE_WEIGHTS,
    DEFAULT_LLM_CALL_BUDGET,
    DEFAULT_MAX_ROUNDS,
    EVIDENCE_MATCH_THRESHOLD,
    BreakScoreWeights,
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:8]}"


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------


class IdeaType(StrEnum):
    STARTUP = "startup"
    SYSTEM = "system"
    PROJECT = "project"


class ClaimType(StrEnum):
    MARKET = "market"
    TECH = "tech"
    ECONOMIC = "economic"
    LEGAL = "legal"
    EXECUTION = "execution"
    SECURITY = "security"


class ClaimSource(StrEnum):
    USER = "user"
    INFERRED = "inferred"


class CritiqueLabel(StrEnum):
    EVIDENCED = "evidenced"
    REASONED = "reasoned"
    UNKNOWN = "unknown"


class Severity(StrEnum):
    FATAL = "fatal"
    MAJOR = "major"
    MINOR = "minor"


class FlawStatus(StrEnum):
    OPEN = "open"
    PATCHED = "patched"
    VERIFIED = "verified"
    REOPENED = "reopened"


class ReplayMethod(StrEnum):
    CALCULATOR = "calculator"
    ATTACKER_RERUN = "attacker_rerun"
    JUDGE_ONLY = "judge_only"


class PatchDecider(StrEnum):
    USER = "user"
    AUTO = "auto"


class SessionStatus(StrEnum):
    INTAKE = "intake"
    DECOMPOSED = "decomposed"
    AWAITING_INPUTS = "awaiting_inputs"
    ATTACKING = "attacking"
    EVIDENCE_GATE = "evidence_gate"
    CROSS_EXAMINING = "cross_examining"
    JUDGING = "judging"
    PATCHING = "patching"
    RETESTING = "retesting"
    COMPLETED = "completed"
    BUDGET_EXHAUSTED = "budget_exhausted"


class StopReason(StrEnum):
    CLEAN_CONVERGENCE = "clean_convergence"
    MAX_ROUNDS_REACHED = "max_rounds_reached"
    BUDGET_EXHAUSTED = "budget_exhausted"
    USER_ABORTED = "user_aborted"
    ERROR = "error"


class RebuttalStance(StrEnum):
    CONCEDE = "concede"
    REINFORCE = "reinforce"
    DISPUTE = "dispute"


class VerificationAction(StrEnum):
    KEEP = "keep"
    DOWNGRADE_TO_REASONED = "downgrade_to_reasoned"
    DOWNGRADE_TO_UNKNOWN = "downgrade_to_unknown"
    DROP = "drop"


class SSEEventType(StrEnum):
    AGENT_STARTED = "agent_started"
    CRITIQUE_ADDED = "critique_added"
    EVIDENCE_VERIFIED = "evidence_verified"
    FLAW_STATUS_CHANGED = "flaw_status_changed"
    ROUND_SUMMARY = "round_summary"
    FINAL_REPORT = "final_report"
    AWAITING_INPUT = "awaiting_input"
    PATCH_PROPOSED = "patch_proposed"
    ERROR = "error"
    BUDGET_WARNING = "budget_warning"


# ---------------------------------------------------------------------------
# Per-Idea-Type Inputs & Clarifying Questions
# ---------------------------------------------------------------------------


class StartupInputs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    price_usd: float | None = Field(default=None, ge=0.0)
    target_users: int | None = Field(default=None, ge=1)
    cac_usd: float | None = Field(default=None, ge=0.0)
    budget_usd: float | None = Field(default=None, ge=0.0)
    team_size: int | None = Field(default=None, ge=1)
    timeline_months: int | None = Field(default=None, ge=1)
    extra: dict[str, Any] = Field(default_factory=dict)


class SystemInputs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    peak_rps: float | None = Field(default=None, gt=0.0)
    daily_active_users: int | None = Field(default=None, ge=1)
    payload_kb: float | None = Field(default=None, gt=0.0)
    latency_sla_ms: float | None = Field(default=None, gt=0.0)
    monthly_infra_budget_usd: float | None = Field(default=None, ge=0.0)
    retention_days: int | None = Field(default=None, ge=1)
    extra: dict[str, Any] = Field(default_factory=dict)


class ProjectInputs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    budget_usd: float | None = Field(default=None, ge=0.0)
    team_size: int | None = Field(default=None, ge=1)
    timeline_weeks: int | None = Field(default=None, ge=1)
    target_deliverables: int | None = Field(default=None, ge=1)
    constraints: str | None = None
    extra: dict[str, Any] = Field(default_factory=dict)


IdeaInputs = StartupInputs | SystemInputs | ProjectInputs

IDEA_INPUT_MODELS: dict[IdeaType, type[StartupInputs] | type[SystemInputs] | type[ProjectInputs]] = {
    IdeaType.STARTUP: StartupInputs,
    IdeaType.SYSTEM: SystemInputs,
    IdeaType.PROJECT: ProjectInputs,
}


def valid_input_fields_for(idea_type: IdeaType) -> set[str]:
    model_cls = IDEA_INPUT_MODELS[idea_type]
    return set(model_cls.model_fields.keys()) - {"extra"}


class ClarifyingQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    text: str = Field(min_length=5)
    maps_to_field: str = Field(min_length=1)

    @field_validator("maps_to_field")
    @classmethod
    def _validate_maps_to_field(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("maps_to_field cannot be blank.")
        return cleaned


class ClarifyingAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_id: str = Field(min_length=1)
    value: str | int | float | bool
    answered_at: datetime = Field(default_factory=_utc_now)


# ---------------------------------------------------------------------------
# Core Domain Schemas
# ---------------------------------------------------------------------------


class Claim(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, description="Short stable claim identifier, e.g. C1.")
    text: str = Field(min_length=3)
    type: ClaimType
    load_bearing: bool = True
    source: ClaimSource


def _validate_http_url_value(value: str) -> str:
    cleaned = value.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Evidence url must be a valid http:// or https:// URL.")
    return cleaned


def _validate_non_blank_text(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be blank.")
    return cleaned


class EvidenceDraft(BaseModel):
    """Attacker-supplied citation draft; cannot set `verified` or `fetched_at`."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    url: str = Field(min_length=1)
    quoted_passage: str = Field(min_length=1)

    @field_validator("url")
    @classmethod
    def _validate_url(cls, value: str) -> str:
        return _validate_http_url_value(value)

    @field_validator("quoted_passage")
    @classmethod
    def _validate_quote(cls, value: str) -> str:
        return _validate_non_blank_text(value, "EvidenceDraft quoted_passage")


class Evidence(BaseModel):
    """System-managed evidence record verified only by the evidence gate."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    url: str = Field(min_length=1)
    quoted_passage: str = Field(min_length=1)
    fetched_at: datetime = Field(default_factory=_utc_now)
    verified: bool = False

    @field_validator("url")
    @classmethod
    def _validate_url(cls, value: str) -> str:
        return _validate_http_url_value(value)

    @field_validator("quoted_passage")
    @classmethod
    def _validate_quote(cls, value: str) -> str:
        return _validate_non_blank_text(value, "Evidence quoted_passage")


def _validate_critique_invariants(
    *,
    severity: Severity,
    label: CritiqueLabel,
    evidence: Evidence | EvidenceDraft | None,
    falsification_test: str,
    require_verified_for_fatal: bool,
) -> None:
    if severity == Severity.FATAL and label != CritiqueLabel.EVIDENCED:
        raise ValueError(
            "Anti-larp violation: only critiques labeled 'evidenced' may be rated severity 'fatal'."
        )

    if label == CritiqueLabel.EVIDENCED and evidence is None:
        raise ValueError("Critiques labeled 'evidenced' must include evidence.")

    if require_verified_for_fatal and severity == Severity.FATAL:
        if not isinstance(evidence, Evidence) or not evidence.verified:
            raise ValueError(
                "Anti-larp violation: Critique severity 'fatal' requires evidence.verified=True."
            )

    if severity != Severity.MINOR and not falsification_test.strip():
        raise ValueError(
            f"Non-minor critique (severity='{severity}') must include a non-empty falsification_test."
        )

    if label == CritiqueLabel.REASONED and not falsification_test.strip():
        raise ValueError(
            "Critiques labeled 'reasoned' must include a non-empty falsification_test."
        )


class AttackerCritiqueDraft(BaseModel):
    """Structured critique output produced by an attacker LLM."""

    model_config = ConfigDict(extra="forbid")

    attacked_claim_id: str = Field(min_length=1)
    failure_scenario: str = Field(min_length=10)
    evidence: EvidenceDraft | None = None
    label: CritiqueLabel
    proposed_severity: Severity
    falsification_test: str = Field(default="")
    suggested_fix: str = Field(min_length=3)

    @model_validator(mode="after")
    def _validate_draft(self, info: ValidationInfo) -> AttackerCritiqueDraft:
        _validate_critique_invariants(
            severity=self.proposed_severity,
            label=self.label,
            evidence=self.evidence,
            falsification_test=self.falsification_test,
            require_verified_for_fatal=False,
        )
        if info.context and "valid_claim_ids" in info.context:
            valid_ids = set(info.context["valid_claim_ids"])
            if self.attacked_claim_id not in valid_ids:
                raise ValueError(
                    f"Unknown attacked_claim_id '{self.attacked_claim_id}'. "
                    f"Valid claim IDs: {sorted(valid_ids)}"
                )
        return self


def _atomic_setattr(model: BaseModel, name: str, value: Any, super_setattr: Any) -> None:
    """Ensure failed validate_assignment mutations never leave the model in a corrupted state."""
    if name not in type(model).model_fields:
        super_setattr(name, value)
        return
    had_prev = name in model.__dict__
    prev_val = model.__dict__.get(name)
    try:
        super_setattr(name, value)
    except Exception:
        if had_prev:
            object.__setattr__(model, name, prev_val)
        else:
            model.__dict__.pop(name, None)
        raise


class Critique(BaseModel):
    model_config = ConfigDict(extra="forbid", validate_assignment=True)

    def __setattr__(self, name: str, value: Any) -> None:
        _atomic_setattr(self, name, value, super().__setattr__)

    id: str = Field(default_factory=lambda: _new_id("CR"))
    agent: str = Field(min_length=1)
    attacked_claim_id: str = Field(min_length=1)
    failure_scenario: str = Field(min_length=10)
    evidence: Evidence | None = None
    label: CritiqueLabel
    severity: Severity
    proposed_severity: Severity | None = None
    falsification_test: str = Field(default="")
    suggested_fix: str = Field(min_length=3)

    # Traceability & scoring metadata
    round_found: int = Field(default=1, ge=1)
    calculator_call_ids: list[str] = Field(default_factory=list)
    likelihood: float | None = Field(default=None, ge=0.0, le=1.0)
    risk_score: float | None = Field(default=None, ge=0.0)
    downgraded_from: CritiqueLabel | None = None
    downgrade_reason: str | None = None

    @model_validator(mode="after")
    def _enforce_anti_larp_rules(self) -> Critique:
        _validate_critique_invariants(
            severity=self.severity,
            label=self.label,
            evidence=self.evidence,
            falsification_test=self.falsification_test,
            require_verified_for_fatal=True,
        )
        return self

    @classmethod
    def from_draft(
        cls,
        draft: AttackerCritiqueDraft,
        *,
        agent: str,
        round_found: int = 1,
        auto_calculator_call_ids: list[str] | None = None,
    ) -> Critique:
        """Convert an attacker draft into a Critique, capping FATAL at MAJOR until verified."""
        evidence: Evidence | None = None
        if draft.evidence is not None:
            evidence = Evidence(
                url=draft.evidence.url,
                quoted_passage=draft.evidence.quoted_passage,
                fetched_at=_utc_now(),
                verified=False,
            )

        capped_severity = (
            Severity.MAJOR
            if draft.proposed_severity == Severity.FATAL
            else draft.proposed_severity
        )

        merged_calc_ids = list(dict.fromkeys(auto_calculator_call_ids or []))

        return cls(
            agent=agent,
            attacked_claim_id=draft.attacked_claim_id,
            failure_scenario=draft.failure_scenario,
            evidence=evidence,
            label=draft.label,
            severity=capped_severity,
            proposed_severity=draft.proposed_severity,
            falsification_test=draft.falsification_test,
            suggested_fix=draft.suggested_fix,
            round_found=round_found,
            calculator_call_ids=merged_calc_ids,
        )

    def mark_evidence_verified(
        self,
        *,
        fetched_at: datetime | None = None,
        promote_if_proposed_fatal: bool = True,
    ) -> Critique:
        """Return a revalidated Critique with evidence.verified=True (and FATAL restored if proposed)."""
        if self.evidence is None:
            raise ValueError("Cannot verify evidence on a critique with evidence=None.")

        verified_evidence = Evidence(
            url=self.evidence.url,
            quoted_passage=self.evidence.quoted_passage,
            fetched_at=fetched_at or _utc_now(),
            verified=True,
        )
        new_severity = (
            Severity.FATAL
            if promote_if_proposed_fatal and self.proposed_severity == Severity.FATAL
            else self.severity
        )
        data = self.model_dump()
        data["evidence"] = verified_evidence.model_dump()
        data["severity"] = new_severity
        return type(self).model_validate(data)

    def downgraded(self, target_label: CritiqueLabel, reason: str) -> Critique:
        """Return a revalidated downgraded copy, capping severity below FATAL if no longer verified evidenced."""
        if target_label == CritiqueLabel.EVIDENCED:
            raise ValueError("downgraded() cannot target 'evidenced'.")

        new_severity = (
            Severity.MAJOR
            if self.severity == Severity.FATAL
            else self.severity
        )
        new_test = self.falsification_test.strip()
        if (target_label == CritiqueLabel.REASONED or new_severity != Severity.MINOR) and not new_test:
            new_test = f"Verify assumption for claim {self.attacked_claim_id}: {self.failure_scenario}"

        data = self.model_dump()
        if self.evidence is not None:
            data["evidence"] = Evidence(
                url=self.evidence.url,
                quoted_passage=self.evidence.quoted_passage,
                fetched_at=self.evidence.fetched_at,
                verified=False,
            ).model_dump()
        data.update(
            {
                "label": target_label,
                "severity": new_severity,
                "falsification_test": new_test,
                "downgraded_from": self.label,
                "downgrade_reason": reason,
            }
        )
        return type(self).model_validate(data)


class ReplayResult(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    round_retested: int = Field(ge=1)
    original_attack_succeeded: bool
    replay_method: ReplayMethod
    recomputed_call_ids: list[str] = Field(default_factory=list)
    reasoning: str = Field(min_length=5)
    new_flaws_induced: list[str] = Field(default_factory=list)
    judge_model: str = Field(min_length=1)

    @model_validator(mode="before")
    @classmethod
    def _strip_computed_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            cleaned = dict(data)
            cleaned.pop("verification_strength", None)
            return cleaned
        return data

    @model_validator(mode="after")
    def _validate_replay(self) -> ReplayResult:
        if self.replay_method == ReplayMethod.CALCULATOR and not self.recomputed_call_ids:
            raise ValueError(
                "ReplayResult with replay_method='calculator' must reference recomputed_call_ids."
            )
        return self

    @computed_field
    @property
    def verification_strength(self) -> str:
        if self.original_attack_succeeded:
            return "failed"
        if self.replay_method == ReplayMethod.JUDGE_ONLY:
            return "weakly verified"
        return "verified"


class Flaw(BaseModel):
    """Ledger entry persisted in SQLite `flaws` table."""

    model_config = ConfigDict(extra="forbid", validate_assignment=True)

    def __setattr__(self, name: str, value: Any) -> None:
        _atomic_setattr(self, name, value, super().__setattr__)

    critique_id: str = Field(min_length=1)
    status: FlawStatus = FlawStatus.OPEN
    round_found: int = Field(ge=1)
    patch_text: str | None = None
    replay_history: list[ReplayResult] = Field(default_factory=list)

    # Ledger metadata for Judge & Export
    id: str = Field(default_factory=lambda: _new_id("FL"))
    attacked_claim_id: str = Field(default="")
    severity: Severity = Severity.MAJOR
    likelihood: float = Field(default=0.5, ge=0.0, le=1.0)
    risk_score: float = Field(default=0.0, ge=0.0)
    merged_critique_ids: list[str] = Field(default_factory=list)
    round_resolved: int | None = Field(default=None, ge=1)

    @property
    def latest_replay(self) -> ReplayResult | None:
        return self.replay_history[-1] if self.replay_history else None

    @property
    def verification_label(self) -> str:
        if self.status == FlawStatus.VERIFIED and self.latest_replay is not None:
            if self.latest_replay.replay_method == ReplayMethod.JUDGE_ONLY:
                return "weakly verified"
            return "verified"
        return self.status.value

    @model_validator(mode="after")
    def _enforce_replay_verification(self) -> Flaw:
        if self.status in {FlawStatus.PATCHED, FlawStatus.VERIFIED}:
            if not self.patch_text or not self.patch_text.strip():
                raise ValueError(
                    f"Flaw with status '{self.status}' must include non-empty patch_text."
                )

        if self.status == FlawStatus.VERIFIED:
            if not self.replay_history:
                raise ValueError("Flaw cannot be marked 'verified' without a replay_history entry.")
            if self.replay_history[-1].original_attack_succeeded:
                raise ValueError(
                    "Anti-larp violation: flaw cannot be 'verified' when latest replay original_attack_succeeded is True."
                )

        return self

    def mark_verified(self, replay: ReplayResult) -> Flaw:
        """Append a passing replay and transition flaw status to VERIFIED with validation."""
        if replay.original_attack_succeeded:
            raise ValueError(
                "Cannot mark flaw verified when replay.original_attack_succeeded is True."
            )
        if not self.patch_text or not self.patch_text.strip():
            raise ValueError("Cannot mark flaw verified without non-empty patch_text.")

        candidate_data = self.model_dump()
        candidate_data["replay_history"] = [
            *(r.model_dump() for r in self.replay_history),
            replay.model_dump(),
        ]
        candidate_data["status"] = FlawStatus.VERIFIED
        candidate_data["round_resolved"] = replay.round_retested
        validated = type(self).model_validate(candidate_data)

        self.replay_history = validated.replay_history
        self.status = validated.status
        self.round_resolved = validated.round_resolved
        return self

    def mark_reopened(self, replay: ReplayResult) -> Flaw:
        """Append a failed replay and transition flaw status to REOPENED."""
        if not replay.original_attack_succeeded:
            raise ValueError(
                "mark_reopened() expects replay.original_attack_succeeded to be True."
            )

        candidate_data = self.model_dump()
        candidate_data["replay_history"] = [
            *(r.model_dump() for r in self.replay_history),
            replay.model_dump(),
        ]
        candidate_data["status"] = FlawStatus.REOPENED
        candidate_data["round_resolved"] = None
        validated = type(self).model_validate(candidate_data)

        self.replay_history = validated.replay_history
        self.status = validated.status
        self.round_resolved = validated.round_resolved
        return self


# ---------------------------------------------------------------------------
# Supporting & Traceability Models (persisted in SQLite `tool_calls` table)
# ---------------------------------------------------------------------------


class ToolCallRecord(BaseModel):
    """Explicit tool/calculator trace persisted in SQLite `tool_calls` table:
    (call_id, session_id, agent, round, tool_name, is_calculator, args_json, result_json, timestamp).
    """

    model_config = ConfigDict(extra="forbid")

    call_id: str = Field(default_factory=lambda: _new_id("TC"))
    session_id: str = Field(default="")
    agent: str = Field(min_length=1)
    round: int = Field(default=0, ge=0)
    tool_name: str = Field(min_length=1)
    is_calculator: bool = False
    arguments: dict[str, Any] = Field(default_factory=dict)
    result: dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=_utc_now)


class LLMBudgetStatus(BaseModel):
    """Router-tracked per-session LLM budget status."""

    model_config = ConfigDict(extra="forbid")

    session_id: str
    calls_used: int = Field(ge=0)
    budget_cap: int = Field(ge=1)
    exhausted: bool = False


class RoundSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    round: int = Field(ge=1)
    critiques_generated: int = Field(ge=0)
    critiques_kept: int = Field(ge=0)
    critiques_downgraded: int = Field(ge=0)
    critiques_dropped: int = Field(ge=0)
    fatal_count: int = Field(ge=0)
    major_count: int = Field(ge=0)
    minor_count: int = Field(ge=0)
    flaws_verified: int = Field(ge=0)
    flaws_reopened: int = Field(ge=0)
    break_score: float = Field(ge=0.0)
    summary_text: str = Field(min_length=1)


class KillTest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(default_factory=lambda: _new_id("KT"))
    claim_id: str = Field(min_length=1)
    flaw_id: str | None = None
    assumption: str = Field(min_length=3)
    experiment: str = Field(min_length=5)
    estimated_cost_usd: float = Field(ge=0.0)
    time_horizon_days: int = Field(ge=1, le=7)
    kill_criterion: str = Field(min_length=5)


# ---------------------------------------------------------------------------
# Agent Structured Output Schemas (validated with up to 2 LLM retries)
# ---------------------------------------------------------------------------


def _validate_question_mappings(
    idea_type: IdeaType, questions: list[ClarifyingQuestion]
) -> None:
    seen_q_ids: set[str] = set()
    valid_fields = valid_input_fields_for(idea_type)
    for question in questions:
        if question.id in seen_q_ids:
            raise ValueError(f"Duplicate clarifying question id '{question.id}'.")
        seen_q_ids.add(question.id)
        if not (
            question.maps_to_field in valid_fields
            or question.maps_to_field.startswith("extra.")
        ):
            raise ValueError(
                f"ClarifyingQuestion '{question.id}' maps_to_field='{question.maps_to_field}' "
                f"is invalid for idea_type='{idea_type}'. Allowed: {sorted(valid_fields)} or 'extra.<key>'."
            )


class DecomposerOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    idea_type: IdeaType
    claims: list[Claim] = Field(min_length=1)
    clarifying_questions: list[ClarifyingQuestion] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def _validate_unique_claims_and_questions(self) -> DecomposerOutput:
        seen_ids: set[str] = set()
        for claim in self.claims:
            if claim.id in seen_ids:
                raise ValueError(f"Duplicate claim id '{claim.id}' in DecomposerOutput.")
            seen_ids.add(claim.id)
        _validate_question_mappings(self.idea_type, self.clarifying_questions)
        return self


class AttackerOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    critiques: list[AttackerCritiqueDraft] = Field(default_factory=list, max_length=6)
    no_findings_reason: str | None = None

    @model_validator(mode="after")
    def _validate_findings_and_claims(self, info: ValidationInfo) -> AttackerOutput:
        if not self.critiques:
            if not self.no_findings_reason or len(self.no_findings_reason.strip()) < 5:
                raise ValueError(
                    "AttackerOutput with empty critiques must provide no_findings_reason (min 5 chars)."
                )
        if info.context and "valid_claim_ids" in info.context:
            valid_ids = set(info.context["valid_claim_ids"])
            invalid = [
                c.attacked_claim_id
                for c in self.critiques
                if c.attacked_claim_id not in valid_ids
            ]
            if invalid:
                raise ValueError(
                    f"Unknown attacked_claim_id(s) {invalid}. Valid claim IDs: {sorted(valid_ids)}"
                )
        return self


class EvidenceVerifierLLMOutput(BaseModel):
    """Schema the Evidence Verifier LLM outputs; code computes reachability and quote match."""

    model_config = ConfigDict(extra="forbid")

    critique_id: str = Field(min_length=1)
    supports_claim: bool
    reason: str = Field(min_length=3)


class EvidenceVerificationResult(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    critique_id: str = Field(min_length=1)
    url_reachable: bool
    passage_match_score: float = Field(ge=0.0, le=100.0)
    passage_found: bool
    supports_claim: bool
    action: VerificationAction
    reason: str = Field(min_length=3)

    @model_validator(mode="after")
    def _enforce_verification_rules(self) -> EvidenceVerificationResult:
        expected_found = self.url_reachable and self.passage_match_score >= EVIDENCE_MATCH_THRESHOLD
        if self.passage_found != expected_found:
            raise ValueError(
                f"passage_found={self.passage_found} must match "
                f"(url_reachable={self.url_reachable} and passage_match_score={self.passage_match_score} >= {EVIDENCE_MATCH_THRESHOLD})."
            )
        if self.action == VerificationAction.KEEP and not (
            self.url_reachable and self.passage_found and self.supports_claim
        ):
            raise ValueError(
                "VerificationAction.KEEP requires url_reachable=True, passage_found=True, and supports_claim=True."
            )
        return self

    @classmethod
    def evaluate(
        cls,
        *,
        critique_id: str,
        url_reachable: bool,
        page_text: str,
        quoted_passage: str,
        llm_decision: EvidenceVerifierLLMOutput | None = None,
        fallback_action: VerificationAction = VerificationAction.DOWNGRADE_TO_REASONED,
    ) -> EvidenceVerificationResult:
        """Compute deterministic fetch + rapidfuzz partial_ratio >= 90 and combine with LLM supports_claim."""
        norm_page = _normalize_whitespace(page_text).lower()
        norm_quote = _normalize_whitespace(quoted_passage).lower()
        if url_reachable and norm_page and norm_quote:
            score = float(fuzz.partial_ratio(norm_quote, norm_page))
        else:
            score = 0.0

        passage_found = url_reachable and score >= EVIDENCE_MATCH_THRESHOLD
        supports_claim = bool(
            url_reachable and passage_found and llm_decision is not None and llm_decision.supports_claim
        )

        if url_reachable and passage_found and supports_claim:
            action = VerificationAction.KEEP
        else:
            if fallback_action == VerificationAction.KEEP:
                fallback_action = VerificationAction.DOWNGRADE_TO_REASONED
            action = fallback_action

        if not url_reachable:
            reason = "Cited URL was unreachable or failed to fetch."
        elif not passage_found:
            reason = (
                f"Quoted passage not found on fetched page "
                f"(rapidfuzz partial_ratio={score:.1f} < {EVIDENCE_MATCH_THRESHOLD:.0f})."
            )
        elif llm_decision is None:
            reason = "No LLM support judgment provided."
        else:
            reason = llm_decision.reason

        return cls(
            critique_id=critique_id,
            url_reachable=url_reachable,
            passage_match_score=round(score, 2),
            passage_found=passage_found,
            supports_claim=supports_claim,
            action=action,
            reason=reason,
        )


class Rebuttal(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(default_factory=lambda: _new_id("RB"))
    round: int = Field(default=1, ge=1)
    from_agent: str = Field(min_length=1)
    target_critique_id: str = Field(min_length=1)
    stance: RebuttalStance
    argument: str = Field(min_length=5)

    @model_validator(mode="after")
    def _validate_target(self, info: ValidationInfo) -> Rebuttal:
        if info.context and "valid_critique_ids" in info.context:
            valid_ids = set(info.context["valid_critique_ids"])
            if self.target_critique_id not in valid_ids:
                raise ValueError(
                    f"Unknown target_critique_id '{self.target_critique_id}'. "
                    f"Valid critique IDs: {sorted(valid_ids)}"
                )
        return self


class CrossExamineOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rebuttals: list[Rebuttal] = Field(default_factory=list)


class JudgeCritiqueEvaluation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    critique_id: str = Field(min_length=1)
    keep: bool = True
    duplicate_of_critique_id: str | None = None
    severity_override: Severity | None = None
    likelihood: float = Field(ge=0.0, le=1.0)
    rationale: str = Field(min_length=3)

    def apply_to_critique(
        self,
        critique: Critique,
        weights: BreakScoreWeights = DEFAULT_BREAK_SCORE_WEIGHTS,
    ) -> Critique:
        """Apply Judge scoring and severity_override, enforcing evidence cap on FATAL."""
        if self.critique_id != critique.id:
            raise ValueError(
                f"Evaluation critique_id '{self.critique_id}' does not match '{critique.id}'."
            )

        target_severity = self.severity_override or critique.severity
        has_verified_evidence = (
            critique.label == CritiqueLabel.EVIDENCED
            and critique.evidence is not None
            and critique.evidence.verified
        )
        if target_severity == Severity.FATAL and not has_verified_evidence:
            target_severity = Severity.MAJOR

        sev_weight = {
            Severity.FATAL: weights.fatal_weight,
            Severity.MAJOR: weights.major_weight,
            Severity.MINOR: weights.minor_weight,
        }[target_severity]

        data = critique.model_dump()
        data["severity"] = target_severity
        data["likelihood"] = self.likelihood
        data["risk_score"] = round(sev_weight * self.likelihood, 2)
        return Critique.model_validate(data)


class JudgeRoundOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    evaluations: list[JudgeCritiqueEvaluation] = Field(default_factory=list)
    history_summary: str = Field(min_length=5)

    @model_validator(mode="after")
    def _validate_eval_targets(self, info: ValidationInfo) -> JudgeRoundOutput:
        if info.context and "valid_critique_ids" in info.context:
            valid_ids = set(info.context["valid_critique_ids"])
            for ev in self.evaluations:
                if ev.critique_id not in valid_ids:
                    raise ValueError(f"Judge evaluated unknown critique_id '{ev.critique_id}'.")
                if ev.duplicate_of_critique_id and ev.duplicate_of_critique_id not in valid_ids:
                    raise ValueError(
                        f"Judge referenced unknown duplicate_of_critique_id '{ev.duplicate_of_critique_id}'."
                    )
        return self


class PatchOption(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(default_factory=lambda: _new_id("PT"))
    title: str = Field(min_length=3)
    patch_text: str = Field(min_length=10)
    trade_offs: str = Field(min_length=5)
    affected_claim_ids: list[str] = Field(default_factory=list)


class FlawPatches(BaseModel):
    model_config = ConfigDict(extra="forbid")

    flaw_id: str = Field(min_length=1)
    options: list[PatchOption] = Field(min_length=2, max_length=2)


class BuilderOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    proposals: list[FlawPatches] = Field(default_factory=list)


class PatchDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    flaw_id: str = Field(min_length=1)
    selected_option_id: str | None = None
    custom_patch_text: str | None = None
    decided_by: PatchDecider = PatchDecider.USER
    decided_at: datetime = Field(default_factory=_utc_now)

    @model_validator(mode="after")
    def _validate_choice(self) -> PatchDecision:
        has_option = bool(self.selected_option_id and self.selected_option_id.strip())
        has_custom = bool(self.custom_patch_text and self.custom_patch_text.strip())
        if has_option == has_custom:
            raise ValueError(
                "PatchDecision must provide exactly one of selected_option_id or non-empty custom_patch_text."
            )
        return self


class ReplayJudgeOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    flaw_id: str = Field(min_length=1)
    original_attack_succeeded: bool
    reasoning: str = Field(min_length=5)


# ---------------------------------------------------------------------------
# Session State Schema
# ---------------------------------------------------------------------------


def _flaw_status_multiplier(flaw: Flaw, weights: BreakScoreWeights) -> float:
    if flaw.status == FlawStatus.OPEN:
        return weights.open_multiplier
    if flaw.status == FlawStatus.PATCHED:
        return weights.patched_multiplier
    if flaw.status == FlawStatus.REOPENED:
        return weights.reopened_multiplier
    # FlawStatus.VERIFIED
    if flaw.latest_replay and flaw.latest_replay.replay_method == ReplayMethod.JUDGE_ONLY:
        return weights.weakly_verified_multiplier
    return weights.verified_multiplier


class Session(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(default_factory=lambda: _new_id("SES"))
    created_at: datetime = Field(default_factory=_utc_now)
    updated_at: datetime = Field(default_factory=_utc_now)
    status: SessionStatus = SessionStatus.INTAKE

    idea_text: str = Field(min_length=5)
    idea_type: IdeaType = IdeaType.STARTUP
    inputs: IdeaInputs | None = None
    clarifying_questions: list[ClarifyingQuestion] = Field(default_factory=list, max_length=5)
    clarifying_answers: list[ClarifyingAnswer] = Field(default_factory=list)

    claims: list[Claim] = Field(default_factory=list)
    critiques: list[Critique] = Field(default_factory=list)
    rebuttals: list[Rebuttal] = Field(default_factory=list)
    flaws: list[Flaw] = Field(default_factory=list)
    patch_proposals: list[FlawPatches] = Field(default_factory=list)
    patch_decisions: list[PatchDecision] = Field(default_factory=list)
    kill_tests: list[KillTest] = Field(default_factory=list)

    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    round: int = Field(default=0, ge=0)
    max_rounds: int = Field(default=DEFAULT_MAX_ROUNDS, ge=1, le=20)
    consecutive_clean_rounds: int = Field(default=0, ge=0)
    stop_reason: StopReason | None = None
    history_summary: str = ""
    round_summaries: list[RoundSummary] = Field(default_factory=list)

    llm_calls_used: int = Field(default=0, ge=0)
    llm_call_budget: int = Field(default=DEFAULT_LLM_CALL_BUDGET, ge=1)
    attacker_model_families: list[str] = Field(default_factory=list)
    judge_model_family: str | None = None
    builder_model_family: str | None = None

    @model_validator(mode="before")
    @classmethod
    def _coerce_inputs_and_strip_computed(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        cleaned = dict(data)
        for computed_key in ("break_score", "attacks_total", "attacks_survived"):
            cleaned.pop(computed_key, None)

        raw_type = cleaned.get("idea_type", IdeaType.STARTUP)
        try:
            idea_type = raw_type if isinstance(raw_type, IdeaType) else IdeaType(raw_type)
        except ValueError:
            return cleaned

        raw_inputs = cleaned.get("inputs")
        expected_cls = IDEA_INPUT_MODELS[idea_type]
        if raw_inputs is None:
            cleaned["inputs"] = expected_cls()
        elif isinstance(raw_inputs, dict):
            cleaned["inputs"] = expected_cls.model_validate(raw_inputs)
        return cleaned

    def compute_break_score(
        self, weights: BreakScoreWeights = DEFAULT_BREAK_SCORE_WEIGHTS
    ) -> float:
        sev_weights = {
            Severity.FATAL: weights.fatal_weight,
            Severity.MAJOR: weights.major_weight,
            Severity.MINOR: weights.minor_weight,
        }
        total = 0.0
        for flaw in self.flaws:
            total += (
                sev_weights[flaw.severity]
                * flaw.likelihood
                * _flaw_status_multiplier(flaw, weights)
            )
        return round(total, 2)

    @computed_field
    @property
    def break_score(self) -> float:
        return self.compute_break_score()

    @computed_field
    @property
    def attacks_total(self) -> int:
        return len(self.flaws)

    @computed_field
    @property
    def attacks_survived(self) -> int:
        return sum(1 for flaw in self.flaws if flaw.status == FlawStatus.VERIFIED)

    @property
    def remaining_llm_budget(self) -> int:
        return max(0, self.llm_call_budget - self.llm_calls_used)

    @model_validator(mode="after")
    def _enforce_session_invariants(self) -> Session:
        # Per-idea-type input check
        expected_input_cls = IDEA_INPUT_MODELS[self.idea_type]
        if self.inputs is None:
            self.inputs = expected_input_cls()
        elif not isinstance(self.inputs, expected_input_cls):
            raise ValueError(
                f"inputs must be {expected_input_cls.__name__} for idea_type='{self.idea_type}', "
                f"got {type(self.inputs).__name__}."
            )

        # Round limit check
        if self.round > self.max_rounds:
            raise ValueError(
                f"Session round ({self.round}) cannot exceed max_rounds ({self.max_rounds})."
            )

        # Rule 7 + Req 10: Judge model family must differ from attackers AND builder.
        if self.judge_model_family:
            if self.judge_model_family in set(self.attacker_model_families):
                raise ValueError(
                    f"Anti-larp violation: judge model family '{self.judge_model_family}' "
                    "must differ from attacker model families."
                )
            if self.builder_model_family and self.builder_model_family == self.judge_model_family:
                raise ValueError(
                    f"Anti-larp violation: builder model family '{self.builder_model_family}' "
                    "must differ from judge model family."
                )

        # Unique claim IDs
        claim_ids: set[str] = set()
        for claim in self.claims:
            if claim.id in claim_ids:
                raise ValueError(f"Duplicate claim id '{claim.id}' in session.")
            claim_ids.add(claim.id)

        # Clarifying questions & answers invariants
        _validate_question_mappings(self.idea_type, self.clarifying_questions)
        question_ids = {q.id for q in self.clarifying_questions}
        for answer in self.clarifying_answers:
            if answer.question_id not in question_ids:
                raise ValueError(
                    f"ClarifyingAnswer references unknown question_id '{answer.question_id}'."
                )

        # Tool call ownership & calculator registry
        calculator_call_ids: set[str] = set()
        for tc in self.tool_calls:
            if tc.session_id and tc.session_id != self.id:
                raise ValueError(
                    f"ToolCallRecord '{tc.call_id}' belongs to session '{tc.session_id}', not '{self.id}'."
                )
            if tc.is_calculator:
                calculator_call_ids.add(tc.call_id)

        # Critiques invariants
        critique_ids: set[str] = set()
        for critique in self.critiques:
            if critique.id in critique_ids:
                raise ValueError(f"Duplicate critique id '{critique.id}' in session.")
            critique_ids.add(critique.id)
            if critique.attacked_claim_id not in claim_ids:
                raise ValueError(
                    f"Critique '{critique.id}' attacks unknown claim_id '{critique.attacked_claim_id}'."
                )
            missing_calc = [
                cid for cid in critique.calculator_call_ids if cid not in calculator_call_ids
            ]
            if missing_calc:
                raise ValueError(
                    f"Critique '{critique.id}' references unlogged calculator call(s): {missing_calc}"
                )

        # Rebuttals invariants
        for rebuttal in self.rebuttals:
            if rebuttal.target_critique_id not in critique_ids:
                raise ValueError(
                    f"Rebuttal '{rebuttal.id}' targets unknown critique_id '{rebuttal.target_critique_id}'."
                )

        # Flaws invariants
        flaw_ids: set[str] = set()
        for flaw in self.flaws:
            if flaw.id in flaw_ids:
                raise ValueError(f"Duplicate flaw id '{flaw.id}' in session.")
            flaw_ids.add(flaw.id)
            if flaw.critique_id not in critique_ids:
                raise ValueError(
                    f"Flaw '{flaw.id}' references unknown critique_id '{flaw.critique_id}'."
                )
            missing_merged = [
                cid for cid in flaw.merged_critique_ids if cid not in critique_ids
            ]
            if missing_merged:
                raise ValueError(
                    f"Flaw '{flaw.id}' merged_critique_ids references unknown critique_id(s): {missing_merged}"
                )
            if flaw.attacked_claim_id and flaw.attacked_claim_id not in claim_ids:
                raise ValueError(
                    f"Flaw '{flaw.id}' references unknown attacked_claim_id '{flaw.attacked_claim_id}'."
                )
            for replay in flaw.replay_history:
                missing_recomputed = [
                    cid for cid in replay.recomputed_call_ids if cid not in calculator_call_ids
                ]
                if missing_recomputed:
                    raise ValueError(
                        f"Flaw '{flaw.id}' replay references unlogged calculator call(s): {missing_recomputed}"
                    )

        # Patch proposals & decisions invariants
        proposal_options_by_flaw: dict[str, set[str]] = {}
        for proposal in self.patch_proposals:
            if proposal.flaw_id not in flaw_ids:
                raise ValueError(
                    f"FlawPatches references unknown flaw_id '{proposal.flaw_id}'."
                )
            proposal_options_by_flaw[proposal.flaw_id] = {opt.id for opt in proposal.options}

        for decision in self.patch_decisions:
            if decision.flaw_id not in flaw_ids:
                raise ValueError(
                    f"PatchDecision references unknown flaw_id '{decision.flaw_id}'."
                )
            if decision.selected_option_id:
                known_options = proposal_options_by_flaw.get(decision.flaw_id)
                if known_options is not None and decision.selected_option_id not in known_options:
                    raise ValueError(
                        f"PatchDecision selected_option_id '{decision.selected_option_id}' "
                        f"not found in proposals for flaw '{decision.flaw_id}'."
                    )

        # Kill tests invariants
        for kt in self.kill_tests:
            if kt.claim_id not in claim_ids:
                raise ValueError(f"KillTest '{kt.id}' references unknown claim_id '{kt.claim_id}'.")
            if kt.flaw_id and kt.flaw_id not in flaw_ids:
                raise ValueError(f"KillTest '{kt.id}' references unknown flaw_id '{kt.flaw_id}'.")

        return self

    def check_invariants(self) -> Session:
        """Re-validate every nested entity and cross-entity invariant (catches model_copy or mutation bypasses).
        Must be called at the end of every LangGraph node.
        """
        validated_inputs = IDEA_INPUT_MODELS[self.idea_type].model_validate(
            (self.inputs or IDEA_INPUT_MODELS[self.idea_type]()).model_dump()
        )
        revalidated_payload = self.model_dump()
        revalidated_payload["inputs"] = validated_inputs.model_dump()
        revalidated_payload["claims"] = [
            Claim.model_validate(c.model_dump()).model_dump() for c in self.claims
        ]
        revalidated_payload["clarifying_questions"] = [
            ClarifyingQuestion.model_validate(q.model_dump()).model_dump()
            for q in self.clarifying_questions
        ]
        revalidated_payload["clarifying_answers"] = [
            ClarifyingAnswer.model_validate(a.model_dump()).model_dump()
            for a in self.clarifying_answers
        ]
        revalidated_payload["tool_calls"] = [
            ToolCallRecord.model_validate(tc.model_dump()).model_dump()
            for tc in self.tool_calls
        ]
        revalidated_payload["critiques"] = [
            Critique.model_validate(c.model_dump()).model_dump() for c in self.critiques
        ]
        revalidated_payload["rebuttals"] = [
            Rebuttal.model_validate(r.model_dump()).model_dump() for r in self.rebuttals
        ]
        revalidated_payload["flaws"] = [
            Flaw.model_validate(f.model_dump()).model_dump() for f in self.flaws
        ]
        revalidated_payload["patch_proposals"] = [
            FlawPatches.model_validate(p.model_dump()).model_dump()
            for p in self.patch_proposals
        ]
        revalidated_payload["patch_decisions"] = [
            PatchDecision.model_validate(d.model_dump()).model_dump()
            for d in self.patch_decisions
        ]
        revalidated_payload["kill_tests"] = [
            KillTest.model_validate(k.model_dump()).model_dump() for k in self.kill_tests
        ]
        revalidated_payload["round_summaries"] = [
            RoundSummary.model_validate(rs.model_dump()).model_dump()
            for rs in self.round_summaries
        ]
        return type(self).model_validate(revalidated_payload)


# ---------------------------------------------------------------------------
# Phase 4 SSE Event Schema
# ---------------------------------------------------------------------------


class SSEEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event: SSEEventType
    session_id: str
    round: int = Field(default=0, ge=0)
    timestamp: datetime = Field(default_factory=_utc_now)
    payload: dict[str, Any] = Field(default_factory=dict)
