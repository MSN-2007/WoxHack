"""PDF extraction, ATS keyword matching, and interview topic queue planning."""

from __future__ import annotations

import io
import json
import re
from typing import Any

from pypdf import PdfReader

from config import get_settings
from prompts import ATS_PLANNER_PROMPT

TECH_KEYWORDS = [
    "Python",
    "FastAPI",
    "Node.js",
    "TypeScript",
    "JavaScript",
    "React",
    "Next.js",
    "PostgreSQL",
    "SQL",
    "Redis",
    "Docker",
    "CI/CD",
    "GitHub Actions",
    "Kubernetes",
    "PyTorch",
    "Scikit-learn",
    "MLflow",
    "Playwright",
    "Vitest",
    "REST API",
    "GraphQL",
    "WebSockets",
    "LiveKit",
    "Supabase",
    "AWS",
    "Git",
    "Indexing",
    "Caching",
    "Microservices",
    "Testing",
    "Accessibility",
]


def extract_resume_text(file_bytes: bytes | None, filename: str | None, fallback_text: str) -> str:
    """Extract text from PDF or text upload, falling back to pasted text."""
    if file_bytes and filename:
        lower = filename.lower()
        if lower.endswith(".pdf"):
            reader = PdfReader(io.BytesIO(file_bytes))
            pages = [page.extract_text() or "" for page in reader.pages]
            extracted = "\n".join(p.strip() for p in pages if p.strip()).strip()
            if extracted:
                return extracted
        else:
            decoded = file_bytes.decode("utf-8", errors="ignore").strip()
            if decoded:
                return decoded
    return (fallback_text or "").strip()


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _extract_target_role(jd_text: str) -> str:
    first_line = next((ln.strip() for ln in jd_text.splitlines() if ln.strip()), "")
    if first_line and len(first_line) <= 72:
        return first_line.lstrip("#*- ").strip()
    return "Software Engineer Intern"


def _heuristic_projects(resume_text: str) -> list[dict[str, Any]]:
    projects: list[dict[str, Any]] = []
    for line in resume_text.splitlines():
        clean = line.strip()
        m = re.match(r"^(?:\d+\.|[-*•])\s*([^:]+):\s*(.+)$", clean)
        if m:
            name = m.group(1).strip()
            desc = m.group(2).strip()
            tech = [kw for kw in TECH_KEYWORDS if kw.lower() in desc.lower()]
            projects.append(
                {
                    "name": name,
                    "tech": tech[:5] or ["Backend", "API"],
                    "probe_hook": desc[:140],
                }
            )
    if not projects:
        projects.append(
            {
                "name": "Core Resume Project",
                "tech": ["API", "Database"],
                "probe_hook": "Architecture, bottleneck mitigation, and measurable outcomes.",
            }
        )
    return projects[:4]


def _heuristic_analyze(
    resume_text: str,
    jd_text: str,
    round_type: str,
    scope: str,
    memory: list[dict],
) -> dict[str, Any]:
    res_l = resume_text.lower()
    jd_l = jd_text.lower()

    jd_keywords = [kw for kw in TECH_KEYWORDS if kw.lower() in jd_l]
    res_keywords = [kw for kw in TECH_KEYWORDS if kw.lower() in res_l]

    matched = [kw for kw in jd_keywords if kw.lower() in res_l]
    if not matched:
        matched = res_keywords[:5] or ["Python", "SQL", "REST API"]
    missing = [kw for kw in jd_keywords if kw.lower() not in res_l]

    # Inject unresolved recurring memory gaps
    memory_gaps = [m["skill_or_topic"] for m in memory if m.get("is_recurring_gap")]
    for mg in memory_gaps:
        if not any(mg.lower() in m.lower() or m.lower() in mg.lower() for m in missing):
            missing.append(mg)

    if not missing:
        missing = ["Docker", "CI/CD"]

    denom = len(matched) + len(missing)
    ats_score = min(95, max(42, round((len(matched) / denom) * 100))) if denom else 72
    projects = _heuristic_projects(resume_text)
    top_project = projects[0]["name"]
    primary_skill = matched[0] if matched else "Core Engineering"
    top_gap = missing[0] if missing else "Production Deployment"

    all_topics = [
        {
            "id": "t1",
            "title": f"{top_project} Deep-Dive",
            "category": "Resume Project",
            "opening_question": (
                f"Hey! Thanks for hopping on. I noticed {top_project} on your resume—what was the most interesting "
                "technical problem you had to solve there, and how'd you design around it?"
            ),
            "starting_difficulty": 2,
        },
        {
            "id": "t2",
            "title": f"{primary_skill} & Data Fundamentals",
            "category": "Core JD Skill",
            "opening_question": (
                f"Nice, let's talk {primary_skill}. Suppose your main endpoint suddenly gets 10x slower in production—"
                "where's the very first place you'd look to figure out what's choking?"
            ),
            "starting_difficulty": 2,
        },
        {
            "id": "t3",
            "title": f"Gap Probe: {top_gap}",
            "category": "JD Role Gap",
            "opening_question": (
                f"I saw {top_gap} on the job description, though it wasn't front and center on your resume. "
                f"How comfortable are you with {top_gap}, and how would you set it up for a real service?"
            ),
            "starting_difficulty": 2,
        },
        {
            "id": "t4",
            "title": "Ownership Under Pressure",
            "category": "Behavioral",
            "opening_question": (
                "Before we wrap up, tell me about a time something you shipped broke right before a demo or deadline—"
                "how did you handle it in the moment?"
            ),
            "starting_difficulty": 2,
        },
    ]

    if round_type == "Behavioral":
        all_topics = [
            all_topics[3],
            {
                "id": "t2",
                "title": "Cross-Team Trade-off & Alignment",
                "category": "Behavioral",
                "opening_question": (
                    "Tell me about a time you disagreed with a teammate on an engineering call—"
                    "how did you talk through the trade-offs together?"
                ),
                "starting_difficulty": 2,
            },
            {
                "id": "t3",
                "title": f"Learning Gap: {top_gap}",
                "category": "JD Role Gap",
                "opening_question": (
                    f"Have you ever had to pick up something unfamiliar fast, like {top_gap}, to keep a project moving?"
                ),
                "starting_difficulty": 2,
            },
            all_topics[0],
        ]

    queue = all_topics[:1] if scope == "single" else all_topics[:4]
    return {
        "target_role": _extract_target_role(jd_text),
        "ats_score": ats_score,
        "matched_keywords": matched,
        "missing_keywords": missing,
        "extracted_projects": projects,
        "topic_queue": queue,
    }


def analyze_resume_and_jd(
    resume_text: str,
    jd_text: str,
    round_type: str,
    scope: str,
    memory: list[dict],
) -> dict[str, Any]:
    """Run Gemini ATS + Topic Planner with reliable heuristic fallback."""
    settings = get_settings()
    if settings.has_gemini:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            memory_summary = [
                {
                    "skill_or_topic": m["skill_or_topic"],
                    "mastery_score": m["mastery_score"],
                    "is_recurring_gap": m.get("is_recurring_gap", False),
                    "last_feedback": m.get("last_feedback", ""),
                }
                for m in memory
            ]
            user_prompt = (
                f"ROUND TYPE: {round_type}\n"
                f"SCOPE: {scope}\n\n"
                f"RESUME:\n{resume_text}\n\n"
                f"TARGET JD:\n{jd_text}\n\n"
                f"PRIOR MEMORY (past weak areas):\n{json.dumps(memory_summary)}"
            )
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=f"{ATS_PLANNER_PROMPT}\n\n{user_prompt}",
            )
            parsed = json.loads(_strip_json_fences(response.text or ""))
            queue = parsed.get("topic_queue") or []
            if scope == "single" and len(queue) > 1:
                queue = queue[:1]
            elif scope == "combined" and len(queue) > 4:
                queue = queue[:4]

            if queue:
                return {
                    "target_role": parsed.get("target_role") or _extract_target_role(jd_text),
                    "ats_score": max(0, min(100, int(parsed.get("ats_score", 70)))),
                    "matched_keywords": parsed.get("matched_keywords") or [],
                    "missing_keywords": parsed.get("missing_keywords") or [],
                    "extracted_projects": parsed.get("extracted_projects") or _heuristic_projects(resume_text),
                    "topic_queue": queue,
                    "llm_provider": "gemini-2.5-flash",
                }
        except Exception:
            pass

    result = _heuristic_analyze(resume_text, jd_text, round_type, scope, memory)
    result["llm_provider"] = "heuristic_fallback"
    return result
