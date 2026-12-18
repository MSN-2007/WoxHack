"""Adaptive turn router for text fallback / non-LiveKit interview turns."""

from __future__ import annotations

import json
import re
from typing import Any

from config import get_settings


def _classify_answer(answer: str, forced_mode: str | None = None) -> tuple[str, str]:
    if forced_mode in ("vague", "strong", "stuck"):
        mapping = {
            "vague": "Vague",
            "strong": "Strong",
            "stuck": "Stuck",
        }
        q = mapping[forced_mode]
        return q, f"Simulated {q.lower()} response."

    lower = answer.lower()
    if any(tok in lower for tok in ("not sure", "don't know", "no idea", "skip", "unsure")):
        return "Stuck", "Candidate indicated uncertainty on the topic."

    has_metrics = bool(re.search(r"\d", answer))
    has_tech_detail = bool(
        re.search(
            r"(redis|ttl|index|b-tree|explain|docker|multi-stage|github actions|utc|lock|stampede|latency|p95|throughput|quantiz|batch|playwright|aria|cache-aside|migration|rollback)",
            lower,
        )
    )
    if len(answer.strip()) < 55 or (not has_metrics and not has_tech_detail):
        return "Vague", "Answer lacked concrete tools, trade-offs, or measurable metrics."
    return "Strong", "Specific technical mechanisms and measurable trade-offs provided."


def _generate_followup_llm(
    topic_title: str,
    candidate_answer: str,
    action: str,
    difficulty: int,
    next_topic_question: str | None,
) -> str | None:
    settings = get_settings()
    if not settings.has_gemini:
        return None
    try:
        from google import genai

        client = genai.Client(api_key=settings.gemini_api_key)
        prompt = (
            "You are a warm, sharp senior engineer having a natural 1-on-1 voice interview. "
            "Reply in 1-2 short, conversational spoken sentences using contractions and reacting briefly to what the candidate just said.\n"
            f"Current topic: {topic_title}\n"
            f"Candidate just said: {candidate_answer}\n"
            f"Router decision: {action} (target difficulty L{difficulty}/5)\n"
        )
        if action == "PROBE_DEEPER":
            prompt += "Briefly acknowledge their point, then ask conversationally for concrete tools, trade-offs, or metrics."
        elif action == "SCALE_UP":
            prompt += "Give a quick natural nod to what worked, then throw in a realistic scale or edge-case curveball."
        elif next_topic_question:
            prompt += f"Wrap up this topic naturally in half a sentence and bridge smoothly into: {next_topic_question}"
        else:
            prompt += "Wrap up warmly and let them know they can click Finish & Evaluate whenever they're ready."

        resp = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
        return (resp.text or "").strip() or None
    except Exception:
        return None


def evaluate_turn_and_adapt(
    session: dict[str, Any],
    candidate_answer: str,
    forced_mode: str | None = None,
) -> dict[str, Any]:
    """Compute the adaptive next move, persist turn state, and return agent_state."""
    topics: list[dict[str, Any]] = session.get("topic_queue") or []
    turns: list[dict[str, Any]] = session.get("turns") or []

    # Reconstruct current position from existing turns
    active_idx = 0
    difficulty = 2
    probe_count = 0
    last_question = topics[0]["opening_question"] if topics else "Tell me about your top project."

    if turns:
        last_turn = turns[-1]
        difficulty = int(last_turn.get("difficulty_level") or 2)
        probe_count = int(last_turn.get("probe_count") or 0)
        last_title = last_turn.get("topic_title", "")
        for idx, t in enumerate(topics):
            if t["title"] == last_title:
                active_idx = idx
                break
        if last_turn.get("router_action") == "PIVOT_TOPIC":
            active_idx = min(len(topics), active_idx + 1)
            probe_count = 0
            difficulty = 2
        last_question = last_turn.get("ai_question", last_question)

    if active_idx >= len(topics):
        return {
            "completed": True,
            "ai_response": "All planned topics are complete. Click Finish & Evaluate to view your Rubric Report.",
            "agent_state": {
                "topic_index": len(topics),
                "topic_title": "Complete",
                "difficulty": difficulty,
                "probe_count": 0,
                "action": "PIVOT_TOPIC",
                "quality": "Strong",
                "reason": "All planned topics completed.",
                "completed_topics": [t["title"] for t in topics],
            },
        }

    current_topic = topics[active_idx]
    quality, base_reason = _classify_answer(candidate_answer, forced_mode)

    if quality == "Vague" and probe_count < 2:
        action = "PROBE_DEEPER"
        probe_count += 1
        reason = f"Vague claim on '{current_topic['title']}': {base_reason} Holding at L{difficulty}."
        fallback_ai = (
            f"Got it—that gives me the high-level idea. On {current_topic['title']}, which exact tools or patterns did you use, "
            "and did you measure any before-and-after numbers?"
        )
    elif quality == "Strong" and probe_count < 2 and difficulty < 4:
        action = "SCALE_UP"
        difficulty = min(5, difficulty + 2)
        probe_count += 1
        reason = f"Metric-backed answer on '{current_topic['title']}'. Scaling difficulty to L{difficulty}."
        fallback_ai = (
            f"Nice, those are solid numbers. Let's push it a bit further—if traffic suddenly jumped 20x or a hot node dropped mid-flight, "
            "how would your setup keep from tipping over?"
        )
    else:
        action = "PIVOT_TOPIC"
        reason = (
            f"Candidate was stuck on '{current_topic['title']}'; pivoting forward."
            if quality == "Stuck"
            else f"Completed '{current_topic['title']}' ({probe_count}/2 probes). Moving to next topic."
        )
        next_idx = active_idx + 1
        if next_idx < len(topics):
            next_topic = topics[next_idx]
            prefix = "No worries at all—let's switch gears." if quality == "Stuck" else "Makes total sense—let's keep moving."
            fallback_ai = f"{prefix} {next_topic['opening_question']}"
        else:
            fallback_ai = "Awesome, that covers everything I had planned! Go ahead and hit Finish & Evaluate to check out your Rubric Report."

    next_q_for_llm = (
        topics[active_idx + 1]["opening_question"]
        if action == "PIVOT_TOPIC" and active_idx + 1 < len(topics)
        else None
    )
    ai_response = (
        _generate_followup_llm(
            current_topic["title"], candidate_answer, action, difficulty, next_q_for_llm
        )
        or fallback_ai
    )

    turn_record = {
        "session_id": session["id"],
        "turn_index": len(turns) + 1,
        "topic_title": current_topic["title"],
        "ai_question": last_question,
        "candidate_answer": candidate_answer,
        "answer_quality": quality,
        "router_action": action,
        "router_reason": reason,
        "difficulty_level": difficulty,
        "probe_count": probe_count,
    }

    next_active_idx = active_idx + 1 if action == "PIVOT_TOPIC" else active_idx
    next_difficulty = 2 if action == "PIVOT_TOPIC" and next_active_idx < len(topics) else difficulty
    next_probe = 0 if action == "PIVOT_TOPIC" else probe_count
    completed_topics = [t["title"] for i, t in enumerate(topics) if i < next_active_idx]

    agent_state = {
        "session_id": session["id"],
        "topic_index": next_active_idx,
        "topic_title": topics[next_active_idx]["title"] if next_active_idx < len(topics) else "Complete",
        "difficulty": next_difficulty,
        "probe_count": next_probe,
        "action": action.replace("_", " "),
        "quality": quality,
        "reason": reason,
        "completed_topics": completed_topics,
        "completed": next_active_idx >= len(topics),
    }

    return {
        "completed": next_active_idx >= len(topics),
        "turn_record": turn_record,
        "ai_response": ai_response,
        "agent_state": agent_state,
    }
