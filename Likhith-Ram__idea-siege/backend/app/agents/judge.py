from __future__ import annotations

import json
from dataclasses import dataclass

from backend.app.agents.base import BaseAgent
from backend.app.config import DEFAULT_BREAK_SCORE_WEIGHTS, BreakScoreWeights, ModelSpec
from backend.app.db import LedgerDB
from backend.app.dedupe import find_duplicate_candidates
from backend.app.llm.router import LLMRouter
from backend.app.models import (
    Critique,
    Flaw,
    FlawStatus,
    JudgeRoundOutput,
    Session,
)


@dataclass(frozen=True)
class JudgeUpdateResult:
    updated_critiques: list[Critique]
    new_flaws: list[Flaw]
    history_summary: str
    model_spec: ModelSpec
    deduped_count: int


class JudgeAgent(BaseAgent):
    """Dedupes critiques, scores severity x likelihood, and updates the flaw ledger on a distinct model family."""

    def __init__(
        self,
        router: LLMRouter,
        db: LedgerDB | None = None,
        weights: BreakScoreWeights = DEFAULT_BREAK_SCORE_WEIGHTS,
    ) -> None:
        super().__init__(
            name="judge",
            router_role="judge",
            prompt_name="judge",
            router=router,
            tools=(),
            db=db,
        )
        self.weights = weights

    def evaluate_round(
        self, session: Session, round_critiques: list[Critique]
    ) -> JudgeUpdateResult:
        forbidden_families = set(session.attacker_model_families)
        if session.builder_model_family:
            forbidden_families.add(session.builder_model_family)

        if not round_critiques:
            # Ensure judge model-family selection is still validated even on zero-critique rounds.
            candidates = self.router.select_candidates(
                "judge", forbidden_families=forbidden_families
            )
            return JudgeUpdateResult(
                updated_critiques=[],
                new_flaws=[],
                history_summary=session.history_summary or f"Round {session.round}: no critiques raised.",
                model_spec=candidates[0],
                deduped_count=0,
            )

        dup_hints = find_duplicate_candidates(round_critiques)
        critique_payload = [
            {
                "id": c.id,
                "agent": c.agent,
                "attacked_claim_id": c.attacked_claim_id,
                "label": c.label.value,
                "severity": c.severity.value,
                "evidence_verified": bool(c.evidence and c.evidence.verified),
                "failure_scenario": c.failure_scenario,
                "falsification_test": c.falsification_test,
                "calculator_call_ids": c.calculator_call_ids,
                "suggested_duplicate_of": dup_hints[c.id][0] if c.id in dup_hints else None,
                "similarity_score": dup_hints[c.id][1] if c.id in dup_hints else None,
            }
            for c in round_critiques
        ]

        user_prompt = (
            f"## Idea ({session.idea_type.value})\n{session.idea_text}\n\n"
            f"## Prior History Summary\n{session.history_summary or 'None'}\n\n"
            f"## Round {session.round} Critiques\n"
            f"{json.dumps(critique_payload, indent=2)}"
        )

        valid_critique_ids = {c.id for c in round_critiques}
        judge_out, _records, spec = self.run_structured(
            session=session,
            user_content=user_prompt,
            response_model=JudgeRoundOutput,
            validation_context={"valid_critique_ids": valid_critique_ids},
            forbidden_families=forbidden_families,
        )

        eval_by_id = {ev.critique_id: ev for ev in judge_out.evaluations}
        critiques_by_id = {c.id: c for c in round_critiques}

        updated_critiques: list[Critique] = []
        merged_children: dict[str, list[str]] = {}
        kept_ids: set[str] = set()
        deduped_count = 0

        for c in round_critiques:
            ev = eval_by_id.get(c.id)
            if ev is not None:
                scored = ev.apply_to_critique(c, weights=self.weights)
                updated_critiques.append(scored)
                if not ev.keep and ev.duplicate_of_critique_id in critiques_by_id:
                    merged_children.setdefault(ev.duplicate_of_critique_id, []).append(c.id)
                    deduped_count += 1
                elif ev.keep:
                    kept_ids.add(c.id)
            elif c.id in dup_hints:
                canon_id = dup_hints[c.id][0]
                merged_children.setdefault(canon_id, []).append(c.id)
                deduped_count += 1
                updated_critiques.append(c)
            else:
                sev_weight = {
                    "fatal": self.weights.fatal_weight,
                    "major": self.weights.major_weight,
                    "minor": self.weights.minor_weight,
                }[c.severity.value]
                data = c.model_dump()
                data["likelihood"] = 0.5
                data["risk_score"] = round(sev_weight * 0.5, 2)
                updated_critiques.append(Critique.model_validate(data))
                kept_ids.add(c.id)

        # Ensure any canonical target of merged duplicates remains in kept_ids
        for canon_id in list(merged_children.keys()):
            if canon_id in critiques_by_id:
                kept_ids.add(canon_id)

        updated_map = {c.id: c for c in updated_critiques}
        new_flaws: list[Flaw] = []
        for cid in kept_ids:
            c = updated_map[cid]
            new_flaws.append(
                Flaw(
                    critique_id=c.id,
                    attacked_claim_id=c.attacked_claim_id,
                    status=FlawStatus.OPEN,
                    round_found=max(1, session.round),
                    severity=c.severity,
                    likelihood=c.likelihood if c.likelihood is not None else 0.5,
                    risk_score=c.risk_score if c.risk_score is not None else 0.0,
                    merged_critique_ids=merged_children.get(c.id, []),
                )
            )

        return JudgeUpdateResult(
            updated_critiques=updated_critiques,
            new_flaws=new_flaws,
            history_summary=judge_out.history_summary,
            model_spec=spec,
            deduped_count=deduped_count,
        )
