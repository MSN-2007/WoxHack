from __future__ import annotations

from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from backend.app.config import DEFAULT_BREAK_SCORE_WEIGHTS, BreakScoreWeights
from backend.app.models import (
    AttackerCritiqueDraft,
    AttackerOutput,
    Claim,
    ClaimSource,
    ClaimType,
    ClarifyingAnswer,
    ClarifyingQuestion,
    Critique,
    CritiqueLabel,
    DecomposerOutput,
    Evidence,
    EvidenceDraft,
    EvidenceVerificationResult,
    EvidenceVerifierLLMOutput,
    Flaw,
    FlawPatches,
    FlawStatus,
    IdeaType,
    JudgeCritiqueEvaluation,
    JudgeRoundOutput,
    KillTest,
    PatchDecider,
    PatchDecision,
    PatchOption,
    ProjectInputs,
    Rebuttal,
    RebuttalStance,
    ReplayMethod,
    ReplayResult,
    Session,
    Severity,
    SSEEvent,
    SSEEventType,
    StartupInputs,
    StopReason,
    SystemInputs,
    ToolCallRecord,
    VerificationAction,
)


def _sample_claims() -> list[Claim]:
    return [
        Claim(
            id="C1",
            text="Users will pay $49/month for automated compliance checks.",
            type=ClaimType.ECONOMIC,
            load_bearing=True,
            source=ClaimSource.USER,
        ),
        Claim(
            id="C2",
            text="Single PostgreSQL instance handles 10k writes/sec without sharding.",
            type=ClaimType.TECH,
            load_bearing=True,
            source=ClaimSource.INFERRED,
        ),
    ]


def _verified_evidence() -> Evidence:
    return Evidence(
        url="https://example.com/postmortem",
        quoted_passage="Database lock contention caused 40% write failures above 1,200 TPS.",
        fetched_at=datetime.now(timezone.utc),
        verified=True,
    )


def _sample_verified_critique(claim_id: str = "C2") -> Critique:
    return Critique(
        id="CR-1",
        agent="systems_architect",
        attacked_claim_id=claim_id,
        failure_scenario="Heavy concurrent writes lock WAL and saturate IOPS well below 10k TPS.",
        evidence=_verified_evidence(),
        label=CritiqueLabel.EVIDENCED,
        severity=Severity.FATAL,
        proposed_severity=Severity.FATAL,
        falsification_test="Run pgbench with 10k TPS realistic JSONB payload for 15 minutes.",
        suggested_fix="Partition hot write tables and buffer ingestion through a queue.",
        calculator_call_ids=["TC-calc1"],
    )


# ---------------------------------------------------------------------------
# 1. EvidenceDraft vs Evidence & FATAL gating
# ---------------------------------------------------------------------------


def test_evidence_draft_rejects_verified_and_fetched_at() -> None:
    with pytest.raises(ValidationError):
        EvidenceDraft(
            url="https://example.com/article",
            quoted_passage="Real quote from source.",
            verified=True,  # type: ignore[call-arg]
        )

    with pytest.raises(ValidationError):
        EvidenceDraft(
            url="https://example.com/article",
            quoted_passage="Real quote from source.",
            fetched_at=datetime.now(timezone.utc),  # type: ignore[call-arg]
        )


def test_draft_to_critique_caps_fatal_at_major_until_verified() -> None:
    draft = AttackerCritiqueDraft(
        attacked_claim_id="C2",
        failure_scenario="Single-node Postgres saturates WAL bandwidth at target load.",
        evidence=EvidenceDraft(
            url="https://example.com/pg-bench",
            quoted_passage="WAL sync latency spikes sharply past 2,000 TPS.",
        ),
        label=CritiqueLabel.EVIDENCED,
        proposed_severity=Severity.FATAL,
        falsification_test="Benchmark 2,000 vs 10,000 TPS on target instance size.",
        suggested_fix="Use asynchronous batching or partitioned write shards.",
    )

    # AttackerCritiqueDraft cannot manually supply calculator_call_ids (auto-attached by Critique.from_draft)
    with pytest.raises(ValidationError):
        AttackerCritiqueDraft(
            attacked_claim_id="C2",
            failure_scenario="Single-node Postgres saturates WAL bandwidth at target load.",
            evidence=None,
            label=CritiqueLabel.REASONED,
            proposed_severity=Severity.MAJOR,
            falsification_test="Benchmark 2,000 vs 10,000 TPS on target instance size.",
            suggested_fix="Use asynchronous batching.",
            calculator_call_ids=["TC-FAKE"],  # type: ignore[call-arg]
        )

    critique = Critique.from_draft(
        draft,
        agent="systems_architect",
        round_found=1,
        auto_calculator_call_ids=["TC-100", "TC-101", "TC-100"],
    )

    assert critique.proposed_severity == Severity.FATAL
    assert critique.severity == Severity.MAJOR
    assert critique.evidence is not None
    assert critique.evidence.verified is False
    assert critique.calculator_call_ids == ["TC-100", "TC-101"]

    # Evidence gate verifies -> FATAL is restored cleanly
    verified = critique.mark_evidence_verified()
    assert verified.evidence is not None
    assert verified.evidence.verified is True
    assert verified.severity == Severity.FATAL


def test_fatal_critique_requires_verified_evidence_and_evidenced_label() -> None:
    unverified_evidence = Evidence(
        url="https://example.com/postmortem",
        quoted_passage="Churn exceeded 18% monthly in SMB segment.",
        verified=False,
    )

    # Unverified evidence cannot be FATAL
    with pytest.raises(ValidationError, match="evidence.verified=True"):
        Critique(
            agent="market_critic",
            attacked_claim_id="C1",
            failure_scenario="SMB churn destroys payback period before CAC recovery.",
            evidence=unverified_evidence,
            label=CritiqueLabel.EVIDENCED,
            severity=Severity.FATAL,
            falsification_test="Run 30-day cohort retention pilot with 20 SMBs.",
            suggested_fix="Require annual contracts or move upmarket.",
        )

    # Reasoned label cannot be FATAL
    with pytest.raises(ValidationError, match="evidenced"):
        Critique(
            agent="red_teamer",
            attacked_claim_id="C1",
            failure_scenario="Attackers abuse free tier GPU quotas within hours.",
            evidence=None,
            label=CritiqueLabel.REASONED,
            severity=Severity.FATAL,
            falsification_test="Test unauthenticated signup abuse rate.",
            suggested_fix="Require card verification and per-IP quotas.",
        )


def test_non_minor_critique_requires_falsification_test() -> None:
    # Major EVIDENCED critique still requires falsification_test
    with pytest.raises(ValidationError, match="falsification_test"):
        Critique(
            agent="market_critic",
            attacked_claim_id="C1",
            failure_scenario="Competitors bundle the feature for free inside existing suites.",
            evidence=_verified_evidence(),
            label=CritiqueLabel.EVIDENCED,
            severity=Severity.MAJOR,
            falsification_test="   ",
            suggested_fix="Focus on regulated workflows incumbent suites skip.",
        )

    # Minor EVIDENCED critique may omit falsification_test
    minor_ev = Critique(
        agent="market_critic",
        attacked_claim_id="C1",
        failure_scenario="Onboarding copy is ambiguous for non-technical buyers.",
        evidence=_verified_evidence(),
        label=CritiqueLabel.EVIDENCED,
        severity=Severity.MINOR,
        falsification_test="",
        suggested_fix="Run 5 user comprehension interviews.",
    )
    assert minor_ev.severity == Severity.MINOR

    # Reasoned critique always requires falsification_test even if minor
    with pytest.raises(ValidationError, match="falsification_test"):
        Critique(
            agent="red_teamer",
            attacked_claim_id="C1",
            failure_scenario="Minor UX confusion on password reset screen.",
            evidence=None,
            label=CritiqueLabel.REASONED,
            severity=Severity.MINOR,
            falsification_test="",
            suggested_fix="Clarify reset error state.",
        )


# ---------------------------------------------------------------------------
# 2. Mutation (validate_assignment=True, frozen nested) & model_copy bypasses
# ---------------------------------------------------------------------------


def test_critique_mutation_and_downgrade_revalidation() -> None:
    critique = _sample_verified_critique()

    # Direct assignment mutation to non-minor empty falsification_test blocked & rolled back
    with pytest.raises(ValidationError):
        critique.falsification_test = ""
    assert critique.falsification_test != ""

    # Direct assignment downgrading label while keeping FATAL blocked & rolled back
    with pytest.raises(ValidationError):
        critique.label = CritiqueLabel.REASONED
    assert critique.label == CritiqueLabel.EVIDENCED

    # Frozen Evidence prevents silent nested mutation of verified=False
    assert critique.evidence is not None
    with pytest.raises(ValidationError):
        critique.evidence.verified = False  # type: ignore[misc]

    # Downgrade caps FATAL -> MAJOR and revalidates
    downgraded = critique.downgraded(
        CritiqueLabel.REASONED, "Fetched page did not contain exact passage."
    )
    assert downgraded.label == CritiqueLabel.REASONED
    assert downgraded.severity == Severity.MAJOR
    assert downgraded.downgraded_from == CritiqueLabel.EVIDENCED
    assert downgraded.evidence is not None and downgraded.evidence.verified is False

    # model_copy bypass caught by Session.check_invariants()
    corrupted = downgraded.model_copy(update={"severity": Severity.FATAL})
    assert corrupted.severity == Severity.FATAL  # bypassed locally
    session = Session(
        idea_text="Build automated compliance SaaS for mid-market fintechs.",
        claims=_sample_claims(),
        tool_calls=[
            ToolCallRecord(
                call_id="TC-calc1",
                agent="systems_architect",
                round=1,
                tool_name="capacity_estimate",
                is_calculator=True,
                arguments={"rps": 10000},
                result={"max_tps": 1200},
            )
        ],
        critiques=[downgraded],
    )
    session.critiques[0] = corrupted
    with pytest.raises(ValidationError, match="Anti-larp violation"):
        session.check_invariants()


def test_flaw_mutation_mark_verified_and_model_copy_bypass() -> None:
    flaw = Flaw(
        id="FL-1",
        critique_id="CR-1",
        attacked_claim_id="C2",
        round_found=1,
        severity=Severity.FATAL,
        likelihood=0.8,
    )

    # Cannot assign VERIFIED without patch_text or replay_history (and rolls back)
    with pytest.raises(ValidationError):
        flaw.status = FlawStatus.VERIFIED
    assert flaw.status == FlawStatus.OPEN

    flaw.patch_text = "Add Kafka ingest buffer and shard PostgreSQL by tenant_id."
    flaw.status = FlawStatus.PATCHED

    failing_replay = ReplayResult(
        round_retested=2,
        original_attack_succeeded=True,
        replay_method=ReplayMethod.CALCULATOR,
        recomputed_call_ids=["TC-calc2"],
        reasoning="Single-shard peak still exceeds IOPS limit during burst.",
        judge_model="gemini-2.5-flash",
    )

    with pytest.raises(ValueError, match="original_attack_succeeded"):
        flaw.mark_verified(failing_replay)

    flaw.mark_reopened(failing_replay)
    assert flaw.status == FlawStatus.REOPENED

    # Frozen ReplayResult prevents mutating original_attack_succeeded
    with pytest.raises(ValidationError):
        flaw.replay_history[0].original_attack_succeeded = False  # type: ignore[misc]

    passing_replay = ReplayResult(
        round_retested=3,
        original_attack_succeeded=False,
        replay_method=ReplayMethod.CALCULATOR,
        recomputed_call_ids=["TC-calc3"],
        reasoning="Sharded writes remain at 35% IOPS utilization at 10k TPS.",
        judge_model="gemini-2.5-flash",
    )
    flaw.mark_verified(passing_replay)
    assert flaw.status == FlawStatus.VERIFIED
    assert flaw.round_resolved == 3
    assert flaw.verification_label == "verified"

    # Mutating replay_history.clear() behind list's back caught by check_invariants()
    session = Session(
        idea_text="Build automated compliance SaaS for mid-market fintechs.",
        claims=_sample_claims(),
        tool_calls=[
            ToolCallRecord(
                call_id="TC-calc1",
                agent="systems_architect",
                round=1,
                tool_name="capacity_estimate",
                is_calculator=True,
            ),
            ToolCallRecord(
                call_id="TC-calc2",
                agent="judge",
                round=2,
                tool_name="capacity_estimate",
                is_calculator=True,
            ),
            ToolCallRecord(
                call_id="TC-calc3",
                agent="judge",
                round=3,
                tool_name="capacity_estimate",
                is_calculator=True,
            ),
        ],
        critiques=[_sample_verified_critique()],
        flaws=[flaw],
    )
    session.check_invariants()

    flaw.replay_history.clear()
    with pytest.raises(ValidationError, match="replay_history"):
        session.check_invariants()

    # model_copy bypasses caught by check_invariants()
    forged_flaw = Flaw(
        id="FL-2",
        critique_id="CR-1",
        attacked_claim_id="C2",
        round_found=1,
    ).model_copy(update={"status": FlawStatus.VERIFIED})
    session.flaws = [forged_flaw]
    with pytest.raises(ValidationError):
        session.check_invariants()

    forged_with_failing_replay = Flaw(
        id="FL-3",
        critique_id="CR-1",
        attacked_claim_id="C2",
        round_found=1,
        patch_text="Some patch",
        replay_history=[failing_replay],
    ).model_copy(update={"status": FlawStatus.VERIFIED})
    session.flaws = [forged_with_failing_replay]
    with pytest.raises(ValidationError, match="original_attack_succeeded"):
        session.check_invariants()


# ---------------------------------------------------------------------------
# 3. EvidenceVerificationResult deterministic + LLM split
# ---------------------------------------------------------------------------


def test_evidence_verification_result_rapidfuzz_and_keep_rules() -> None:
    page_text = (
        "Postmortem report: During Black Friday, database lock contention caused "
        "40% write failures above 1,200 TPS across the primary cluster."
    )
    quote = "Database lock contention caused 40% write failures above 1,200 TPS."

    res_keep = EvidenceVerificationResult.evaluate(
        critique_id="CR-1",
        url_reachable=True,
        page_text=page_text,
        quoted_passage=quote,
        llm_decision=EvidenceVerifierLLMOutput(
            critique_id="CR-1",
            supports_claim=True,
            reason="Postmortem directly confirms single primary lock contention above 1.2k TPS.",
        ),
    )
    assert res_keep.url_reachable is True
    assert res_keep.passage_found is True
    assert res_keep.passage_match_score >= 90.0
    assert res_keep.action == VerificationAction.KEEP

    # Unreachable URL forces downgrade even if LLM somehow said supports_claim=True
    res_unreachable = EvidenceVerificationResult.evaluate(
        critique_id="CR-1",
        url_reachable=False,
        page_text="",
        quoted_passage=quote,
        llm_decision=EvidenceVerifierLLMOutput(
            critique_id="CR-1",
            supports_claim=True,
            reason="Irrelevant",
        ),
    )
    assert res_unreachable.passage_found is False
    assert res_unreachable.supports_claim is False
    assert res_unreachable.action == VerificationAction.DOWNGRADE_TO_REASONED

    # Fabricated quote (< 90 partial_ratio) fails passage_found
    res_bad_quote = EvidenceVerificationResult.evaluate(
        critique_id="CR-1",
        url_reachable=True,
        page_text=page_text,
        quoted_passage="PostgreSQL explodes immediately at exactly 50 requests per second.",
        llm_decision=EvidenceVerifierLLMOutput(
            critique_id="CR-1",
            supports_claim=True,
            reason="Supports",
        ),
    )
    assert res_bad_quote.passage_found is False
    assert res_bad_quote.action == VerificationAction.DOWNGRADE_TO_REASONED

    # Inconsistent manual construction rejected
    with pytest.raises(ValidationError, match="VerificationAction.KEEP"):
        EvidenceVerificationResult(
            critique_id="CR-1",
            url_reachable=True,
            passage_match_score=95.0,
            passage_found=True,
            supports_claim=False,
            action=VerificationAction.KEEP,
            reason="Does not support claim.",
        )

    with pytest.raises(ValidationError, match="passage_found"):
        EvidenceVerificationResult(
            critique_id="CR-1",
            url_reachable=True,
            passage_match_score=70.0,
            passage_found=True,
            supports_claim=True,
            action=VerificationAction.DROP,
            reason="Below threshold.",
        )


# ---------------------------------------------------------------------------
# 4. ReplayMethod, judge_only -> "weakly verified", recomputed_call_ids
# ---------------------------------------------------------------------------


def test_replay_methods_and_weakly_verified_reporting() -> None:
    with pytest.raises(ValidationError, match="recomputed_call_ids"):
        ReplayResult(
            round_retested=2,
            original_attack_succeeded=False,
            replay_method=ReplayMethod.CALCULATOR,
            recomputed_call_ids=[],
            reasoning="Recalculated unit economics safely.",
            judge_model="gemini-2.5-flash",
        )

    judge_only = ReplayResult(
        round_retested=2,
        original_attack_succeeded=False,
        replay_method=ReplayMethod.JUDGE_ONLY,
        reasoning="Patch text appears to mitigate credential stuffing vector.",
        judge_model="gemini-2.5-flash",
    )
    assert judge_only.verification_strength == "weakly verified"

    flaw = Flaw(
        id="FL-W1",
        critique_id="CR-1",
        attacked_claim_id="C2",
        round_found=1,
        severity=Severity.MAJOR,
        likelihood=1.0,
        patch_text="Add adaptive rate limiting and MFA challenge.",
    )
    flaw.mark_verified(judge_only)
    assert flaw.verification_label == "weakly verified"


# ---------------------------------------------------------------------------
# 5 & 6. Empty AttackerOutput, unique claim IDs, target ID validation
# ---------------------------------------------------------------------------


def test_attacker_output_empty_requires_reason_and_context_validates_claims() -> None:
    with pytest.raises(ValidationError, match="no_findings_reason"):
        AttackerOutput(critiques=[])

    empty_ok = AttackerOutput(
        critiques=[],
        no_findings_reason="All claims within systems scope have concrete mitigations.",
    )
    assert empty_ok.critiques == []

    # Invalid attacked_claim_id rejected when validation context is supplied
    bad_claim_payload = {
        "critiques": [
            {
                "attacked_claim_id": "C999",
                "failure_scenario": "Unbounded memory growth under long websocket streams.",
                "evidence": None,
                "label": "reasoned",
                "proposed_severity": "major",
                "falsification_test": "Open 10k concurrent streams for 1 hour.",
                "suggested_fix": "Set per-connection buffer cap and idle timeout.",
            }
        ]
    }
    with pytest.raises(ValidationError, match="C999"):
        AttackerOutput.model_validate(
            bad_claim_payload, context={"valid_claim_ids": {"C1", "C2"}}
        )


def test_decomposer_unique_claims_and_rebuttal_target_context() -> None:
    dup_claims = [
        Claim(id="C1", text="First claim", type=ClaimType.MARKET, source=ClaimSource.USER),
        Claim(id="C1", text="Duplicate claim", type=ClaimType.TECH, source=ClaimSource.INFERRED),
    ]
    with pytest.raises(ValidationError, match="Duplicate claim id"):
        DecomposerOutput(idea_type=IdeaType.STARTUP, claims=dup_claims)

    with pytest.raises(ValidationError, match="Unknown target_critique_id"):
        Rebuttal.model_validate(
            {
                "from_agent": "systems_architect",
                "target_critique_id": "CR-MISSING",
                "stance": "dispute",
                "argument": "Queue already absorbs spikes.",
            },
            context={"valid_critique_ids": {"CR-1"}},
        )

    # Session enforces claim existence and rebuttal targets too
    with pytest.raises(ValidationError, match="unknown claim_id"):
        Session(
            idea_text="Build automated compliance SaaS for mid-market fintechs.",
            claims=_sample_claims(),
            critiques=[_sample_verified_critique(claim_id="C99")],
        )

    with pytest.raises(ValidationError, match="unknown critique_id"):
        Session(
            idea_text="Build automated compliance SaaS for mid-market fintechs.",
            claims=_sample_claims(),
            tool_calls=[
                ToolCallRecord(
                    call_id="TC-calc1",
                    agent="systems_architect",
                    round=1,
                    tool_name="capacity_estimate",
                    is_calculator=True,
                )
            ],
            critiques=[_sample_verified_critique()],
            rebuttals=[
                Rebuttal(
                    from_agent="market_critic",
                    target_critique_id="CR-UNKNOWN",
                    stance=RebuttalStance.CONCEDE,
                    argument="Confirmed bottleneck.",
                )
            ],
        )


# ---------------------------------------------------------------------------
# 7. Computed break_score, attacks_total, attacks_survived
# ---------------------------------------------------------------------------


def test_computed_break_score_and_attack_counts_from_flaws() -> None:
    critique_open = _sample_verified_critique("C2")
    critique_weak = Critique(
        id="CR-2",
        agent="market_critic",
        attacked_claim_id="C1",
        failure_scenario="Enterprise procurement cycles exceed 6 months runway.",
        label=CritiqueLabel.REASONED,
        severity=Severity.MAJOR,
        falsification_test="Track 10 prospect procurement timelines.",
        suggested_fix="Offer self-serve monthly pilot tier.",
    )
    critique_strong = Critique(
        id="CR-3",
        agent="red_teamer",
        attacked_claim_id="C1",
        failure_scenario="Webhook replay lets attacker spoof billing events.",
        label=CritiqueLabel.REASONED,
        severity=Severity.MAJOR,
        falsification_test="Replay signed webhook payload twice.",
        suggested_fix="Verify HMAC timestamp window and idempotency key.",
    )

    flaw_open = Flaw(
        id="FL-1",
        critique_id="CR-1",
        attacked_claim_id="C2",
        round_found=1,
        severity=Severity.FATAL,
        likelihood=0.8,
        status=FlawStatus.OPEN,
    )
    flaw_weak = Flaw(
        id="FL-2",
        critique_id="CR-2",
        attacked_claim_id="C1",
        round_found=1,
        severity=Severity.MAJOR,
        likelihood=1.0,
        patch_text="Launch $49/mo credit-card self-serve plan.",
    ).mark_verified(
        ReplayResult(
            round_retested=2,
            original_attack_succeeded=False,
            replay_method=ReplayMethod.JUDGE_ONLY,
            reasoning="Self-serve bypasses enterprise procurement.",
            judge_model="gemini-2.5-flash",
        )
    )
    flaw_strong = Flaw(
        id="FL-3",
        critique_id="CR-3",
        attacked_claim_id="C1",
        round_found=1,
        severity=Severity.MAJOR,
        likelihood=0.5,
        patch_text="Reject timestamps > 300s old and store event IDs in Redis.",
    ).mark_verified(
        ReplayResult(
            round_retested=2,
            original_attack_succeeded=False,
            replay_method=ReplayMethod.ATTACKER_RERUN,
            reasoning="Red-teamer rerun failed to replay webhook.",
            judge_model="gemini-2.5-flash",
        )
    )

    session = Session(
        idea_text="Build automated compliance SaaS for mid-market fintechs.",
        claims=_sample_claims(),
        tool_calls=[
            ToolCallRecord(
                call_id="TC-calc1",
                agent="systems_architect",
                round=1,
                tool_name="capacity_estimate",
                is_calculator=True,
            )
        ],
        critiques=[critique_open, critique_weak, critique_strong],
        flaws=[flaw_open, flaw_weak, flaw_strong],
    )

    expected = round(
        DEFAULT_BREAK_SCORE_WEIGHTS.fatal_weight * 0.8 * DEFAULT_BREAK_SCORE_WEIGHTS.open_multiplier
        + DEFAULT_BREAK_SCORE_WEIGHTS.major_weight
        * 1.0
        * DEFAULT_BREAK_SCORE_WEIGHTS.weakly_verified_multiplier
        + DEFAULT_BREAK_SCORE_WEIGHTS.major_weight
        * 0.5
        * DEFAULT_BREAK_SCORE_WEIGHTS.verified_multiplier,
        2,
    )
    assert session.attacks_total == 3
    assert session.attacks_survived == 2
    assert session.break_score == expected

    # Custom config weights work cleanly
    custom = BreakScoreWeights(fatal_weight=100.0, weakly_verified_multiplier=0.5)
    assert session.compute_break_score(custom) == round(100.0 * 0.8 + 15.0 * 1.0 * 0.5, 2)

    # Forged computed fields in serialized input are ignored, and round-trip succeeds
    dumped = session.model_dump()
    dumped["break_score"] = 0.0
    dumped["attacks_total"] = 999
    reloaded = Session.model_validate(dumped)
    assert reloaded.break_score == expected
    assert reloaded.attacks_total == 3


# ---------------------------------------------------------------------------
# 8. Per-idea-type inputs & ClarifyingQuestion(id, text, maps_to_field)
# ---------------------------------------------------------------------------


def test_per_idea_type_inputs_and_clarifying_questions() -> None:
    sys_session = Session(
        idea_text="Multi-region event ingestion pipeline with sub-50ms p99 SLA.",
        idea_type=IdeaType.SYSTEM,
        inputs=SystemInputs(peak_rps=2500.0, latency_sla_ms=50.0),
        clarifying_questions=[
            ClarifyingQuestion(
                id="Q1",
                text="What is your monthly infrastructure budget in USD?",
                maps_to_field="monthly_infra_budget_usd",
            )
        ],
        clarifying_answers=[ClarifyingAnswer(question_id="Q1", value=1200.0)],
    )
    assert isinstance(sys_session.inputs, SystemInputs)

    # Empty dict round-trip preserves SystemInputs (does not collide with StartupInputs)
    reloaded = Session.model_validate(sys_session.model_dump())
    assert isinstance(reloaded.inputs, SystemInputs)

    # Mismatched input type rejected
    with pytest.raises(ValidationError, match="SystemInputs"):
        Session(
            idea_text="Multi-region event ingestion pipeline.",
            idea_type=IdeaType.SYSTEM,
            inputs=StartupInputs(price_usd=49.0),
        )

    # Invalid maps_to_field for idea_type rejected
    with pytest.raises(ValidationError, match="maps_to_field"):
        DecomposerOutput(
            idea_type=IdeaType.PROJECT,
            claims=_sample_claims(),
            clarifying_questions=[
                ClarifyingQuestion(
                    id="Q1",
                    text="What is peak RPS?",
                    maps_to_field="peak_rps",  # valid for SYSTEM, invalid for PROJECT
                )
            ],
        )

    # Unknown answer question_id rejected
    with pytest.raises(ValidationError, match="unknown question_id"):
        Session(
            idea_text="Internal data migration project.",
            idea_type=IdeaType.PROJECT,
            inputs=ProjectInputs(team_size=4, timeline_weeks=8),
            clarifying_questions=[
                ClarifyingQuestion(
                    id="Q1",
                    text="What is the fixed budget?",
                    maps_to_field="budget_usd",
                )
            ],
            clarifying_answers=[ClarifyingAnswer(question_id="Q99", value=5000)],
        )


# ---------------------------------------------------------------------------
# 9 & 10. PatchDecision, SSE events, model families, severity_override, stop_reason
# ---------------------------------------------------------------------------


def test_patch_decision_and_sse_events() -> None:
    # Exactly one of selected_option_id or custom_patch_text allowed
    with pytest.raises(ValidationError, match="PatchDecision"):
        PatchDecision(flaw_id="FL-1")

    with pytest.raises(ValidationError, match="PatchDecision"):
        PatchDecision(
            flaw_id="FL-1",
            selected_option_id="PT-1",
            custom_patch_text="Custom patch text",
        )

    opt1 = PatchOption(
        id="PT-1",
        title="Queue + shard",
        patch_text="Buffer writes via SQS and shard Postgres by tenant.",
        trade_offs="Adds eventual consistency (~200ms lag).",
    )
    opt2 = PatchOption(
        id="PT-2",
        title="Move to CockroachDB",
        patch_text="Replace single Postgres primary with distributed SQL.",
        trade_offs="Higher baseline monthly cost (+$400/mo).",
    )
    proposals = FlawPatches(flaw_id="FL-1", options=[opt1, opt2])

    session = Session(
        idea_text="Build automated compliance SaaS for mid-market fintechs.",
        claims=_sample_claims(),
        tool_calls=[
            ToolCallRecord(
                call_id="TC-calc1",
                agent="systems_architect",
                round=1,
                tool_name="capacity_estimate",
                is_calculator=True,
            )
        ],
        critiques=[_sample_verified_critique()],
        flaws=[Flaw(id="FL-1", critique_id="CR-1", attacked_claim_id="C2", round_found=1)],
        patch_proposals=[proposals],
        patch_decisions=[
            PatchDecision(
                flaw_id="FL-1",
                selected_option_id="PT-1",
                decided_by=PatchDecider.USER,
            )
        ],
        max_rounds=4,
        stop_reason=StopReason.CLEAN_CONVERGENCE,
    )
    session.check_invariants()

    # Unknown option ID rejected
    session.patch_decisions[0] = PatchDecision(
        flaw_id="FL-1", selected_option_id="PT-UNKNOWN"
    )
    with pytest.raises(ValidationError, match="selected_option_id"):
        session.check_invariants()

    # All required SSE events exist
    expected_events = {
        "agent_started",
        "critique_added",
        "evidence_verified",
        "flaw_status_changed",
        "round_summary",
        "final_report",
        "awaiting_input",
        "patch_proposed",
        "error",
        "budget_warning",
    }
    assert {e.value for e in SSEEventType} == expected_events
    ev = SSEEvent(event=SSEEventType.BUDGET_WARNING, session_id=session.id, round=1)
    assert ev.event == SSEEventType.BUDGET_WARNING


def test_model_family_separation_and_judge_severity_override_cap() -> None:
    # Builder must differ from Judge
    with pytest.raises(ValidationError, match="builder model family"):
        Session(
            idea_text="Build automated compliance SaaS for mid-market fintechs.",
            attacker_model_families=["llama"],
            judge_model_family="gemini",
            builder_model_family="gemini",
        )

    # Attacker must differ from Judge
    with pytest.raises(ValidationError, match="attacker model families"):
        Session(
            idea_text="Build automated compliance SaaS for mid-market fintechs.",
            attacker_model_families=["llama", "gemini"],
            judge_model_family="gemini",
        )

    # Judge severity_override=FATAL capped at MAJOR when critique lacks verified evidence
    reasoned = Critique(
        id="CR-R1",
        agent="red_teamer",
        attacked_claim_id="C1",
        failure_scenario="Prompt injection leaks tenant compliance PDFs.",
        label=CritiqueLabel.REASONED,
        severity=Severity.MAJOR,
        falsification_test="Run indirect prompt injection suite on parser.",
        suggested_fix="Isolate tenant context and sanitize extracted text.",
    )
    judge_eval = JudgeCritiqueEvaluation(
        critique_id="CR-R1",
        keep=True,
        severity_override=Severity.FATAL,
        likelihood=0.9,
        rationale="High impact security risk.",
    )
    applied = judge_eval.apply_to_critique(reasoned)
    assert applied.severity == Severity.MAJOR
    assert applied.risk_score == round(DEFAULT_BREAK_SCORE_WEIGHTS.major_weight * 0.9, 2)

    # Judge severity_override=FATAL succeeds when critique HAS verified evidence
    verified = _sample_verified_critique().model_copy(update={"severity": Severity.MAJOR})
    applied_verified = JudgeCritiqueEvaluation(
        critique_id="CR-1",
        keep=True,
        severity_override=Severity.FATAL,
        likelihood=0.8,
        rationale="Verified postmortem proves failure.",
    ).apply_to_critique(verified)
    assert applied_verified.severity == Severity.FATAL
    assert applied_verified.risk_score == round(
        DEFAULT_BREAK_SCORE_WEIGHTS.fatal_weight * 0.8, 2
    )

    # JudgeRoundOutput context validates duplicate_of_critique_id
    with pytest.raises(ValidationError, match="duplicate_of_critique_id"):
        JudgeRoundOutput.model_validate(
            {
                "evaluations": [
                    {
                        "critique_id": "CR-1",
                        "keep": False,
                        "duplicate_of_critique_id": "CR-NONEXISTENT",
                        "likelihood": 0.5,
                        "rationale": "Duplicate.",
                    }
                ],
                "history_summary": "Round 1 completed.",
            },
            context={"valid_critique_ids": {"CR-1"}},
        )


def test_kill_test_and_calculator_trace_invariants() -> None:
    with pytest.raises(ValidationError, match="unlogged calculator call"):
        Session(
            idea_text="Build automated compliance SaaS for mid-market fintechs.",
            claims=_sample_claims(),
            critiques=[
                Critique(
                    id="CR-1",
                    agent="market_critic",
                    attacked_claim_id="C1",
                    failure_scenario="CAC exceeds 12-month gross margin at $49/mo.",
                    label=CritiqueLabel.REASONED,
                    severity=Severity.MAJOR,
                    falsification_test="Run $300 search ad test measuring qualified demo CAC.",
                    suggested_fix="Raise entry price to $149/mo.",
                    calculator_call_ids=["TC-UNLOGGED"],
                )
            ],
        )

    with pytest.raises(ValidationError, match="unknown claim_id"):
        Session(
            idea_text="Build automated compliance SaaS for mid-market fintechs.",
            claims=_sample_claims(),
            kill_tests=[
                KillTest(
                    claim_id="C999",
                    assumption="Willingness to pay $49/mo",
                    experiment="Landing page + Stripe checkout intent test",
                    estimated_cost_usd=50.0,
                    time_horizon_days=5,
                    kill_criterion="<2% checkout click-through from 200 qualified visits",
                )
            ],
        )
