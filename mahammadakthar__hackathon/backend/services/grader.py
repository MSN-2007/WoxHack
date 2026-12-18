"""Rubric Grader and Cross-Session Memory Updater (/api/report)."""

from __future__ import annotations

import json
import re
from typing import Any

from config import get_settings
from prompts import RUBRIC_GRADER_PROMPT


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _heuristic_grade(session: dict[str, Any]) -> dict[str, Any]:
    turns: list[dict[str, Any]] = session.get("turns") or []
    missing: list[str] = session.get("missing_keywords") or []
    ats_score = int(session.get("ats_score") or 72)

    strong_count = sum(1 for t in turns if t.get("answer_quality") == "Strong")
    vague_count = sum(1 for t in turns if t.get("answer_quality") == "Vague")
    stuck_count = sum(1 for t in turns if t.get("answer_quality") == "Stuck")
    peak_diff = max((int(t.get("difficulty_level") or 2) for t in turns), default=2)

    tech = min(96, max(48, 72 + strong_count * 7 - vague_count * 4 - stuck_count * 8))
    jd_align = min(95, max(48, ats_score + strong_count * 4 - stuck_count * 6))
    problem_solving = min(95, max(50, 70 + (peak_diff - 2) * 7 - stuck_count * 6))
    comm = min(95, max(52, 77 + strong_count * 4 - vague_count * 5))
    tradeoffs = min(94, max(48, 69 + strong_count * 6 - vague_count * 4 - stuck_count * 5))
    overall = round((tech + jd_align + problem_solving + comm + tradeoffs) / 5)

    verdict = "Strong Hire" if overall >= 80 else ("Lean Hire" if overall >= 66 else "Needs Prep")

    critiques = []
    for t in turns:
        qual = t.get("answer_quality") or "Vague"
        status = "Gap" if qual == "Stuck" else qual
        quote = (t.get("candidate_answer") or "")[:180]
        critiques.append(
            {
                "topic": t.get("topic_title", "Interview Turn"),
                "quote": quote,
                "status": status,
                "feedback": t.get("router_reason") or "Evaluated against concrete architecture & metrics criteria.",
                "stronger_framing": (
                    f"Anchor '{t.get('topic_title', 'this topic')}' with specific tools, failure modes, "
                    "and measurable before/after metrics (e.g., p95 latency, throughput, or test coverage)."
                ),
            }
        )

    if not critiques:
        critiques.append(
            {
                "topic": "Session Overview",
                "quote": "Session evaluated prior to recorded voice turns.",
                "status": "Gap",
                "feedback": "Complete at least 1-2 turns in the Live Room for verbatim evidence critiques.",
                "stronger_framing": "Walk through a resume project with specific tools, metrics, and edge-case trade-offs.",
            }
        )

    memory_updates = []
    topic_scores: dict[str, list[int]] = {}
    for t in turns:
        title = t.get("topic_title", "General")
        q = t.get("answer_quality")
        val = 84 if q == "Strong" else (58 if q == "Vague" else 40)
        topic_scores.setdefault(title, []).append(val)

    for title, vals in topic_scores.items():
        avg_val = round(sum(vals) / len(vals))
        memory_updates.append(
            {
                "skill_or_topic": title,
                "mastery_score": avg_val,
                "is_recurring_gap": avg_val < 65,
                "last_feedback": f"Scored {avg_val}% across {len(vals)} turn(s) in recent round.",
            }
        )

    for kw in missing[:2]:
        if not any(kw.lower() in m["skill_or_topic"].lower() for m in memory_updates):
            memory_updates.append(
                {
                    "skill_or_topic": kw,
                    "mastery_score": 45,
                    "is_recurring_gap": True,
                    "last_feedback": "Highlighted as an unresolved JD keyword gap.",
                }
            )

    prep_tasks = [
        {
            "priority": "High",
            "title": f"Close JD Gap: {', '.join(missing[:2]) or 'Production Tooling'}",
            "description": "Build a minimal working example and practice explaining trade-offs in 90 seconds.",
        },
        {
            "priority": "High",
            "title": "Quantify project answers with p95 & scale metrics",
            "description": "Rewrite your top resume project pitch with concrete numbers and failure handling.",
        },
        {
            "priority": "Medium",
            "title": "Drill adaptive Level 4 edge-case follow-ups",
            "description": "Re-run a Single Drill targeting concurrency, indexing, or schema migrations.",
        },
    ]

    return {
        "overall_score": overall,
        "verdict": verdict,
        "rubric_scores": {
            "technical_depth": tech,
            "jd_alignment": jd_align,
            "problem_solving": problem_solving,
            "communication": comm,
            "system_tradeoffs": tradeoffs,
        },
        "critiques": critiques,
        "memory_updates": memory_updates,
        "prep_tasks": prep_tasks,
        "grader_provider": "heuristic_fallback",
    }


def grade_session(session: dict[str, Any]) -> dict[str, Any]:
    """Grade all session turns via Gemini Pro/Flash with deterministic fallback."""
    settings = get_settings()
    turns = session.get("turns") or []

    if settings.has_gemini and turns:
        from google import genai

        client = genai.Client(api_key=settings.gemini_api_key)
        transcript_payload = [
            {
                "turn": t.get("turn_index"),
                "topic": t.get("topic_title"),
                "ai_question": t.get("ai_question"),
                "candidate_answer": t.get("candidate_answer"),
                "answer_quality": t.get("answer_quality"),
                "router_action": t.get("router_action"),
                "router_reason": t.get("router_reason"),
                "difficulty_level": t.get("difficulty_level"),
            }
            for t in turns
        ]
        user_prompt = (
            f"TARGET ROLE: {session.get('target_role')}\n"
            f"TARGET JD:\n{session.get('jd_text')}\n\n"
            f"ATS MISSING KEYWORDS: {json.dumps(session.get('missing_keywords') or [])}\n\n"
            f"FULL TRANSCRIPT & SECRET CHECK LOGS:\n{json.dumps(transcript_payload, indent=2)}"
        )

        for model_name in ("gemini-2.5-pro", "gemini-2.5-flash"):
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=f"{RUBRIC_GRADER_PROMPT}\n\n{user_prompt}",
                )
                parsed = json.loads(_strip_json_fences(resp.text or ""))
                if "overall_score" in parsed and "rubric_scores" in parsed:
                    parsed["overall_score"] = max(0, min(100, int(parsed["overall_score"])))
                    parsed["grader_provider"] = model_name
                    return parsed
            except Exception:
                continue

    return _heuristic_grade(session)
