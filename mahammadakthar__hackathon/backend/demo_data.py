"""Demo candidate profiles and deterministic UUID helpers."""

from __future__ import annotations
import uuid

DEMO_USERS: dict[str, dict] = {
    "priya": {
        "slug": "priya",
        "uuid": str(uuid.uuid5(uuid.NAMESPACE_DNS, "preppulse-demo-priya")),
        "email": "priya.demo@preppulse.local",
        "full_name": "Priya Sharma",
        "initials": "PS",
        "target_role": "Backend Engineer Intern",
        "role_tag": "Backend Engineer Intern • B.Tech CSE",
        "resume_file": "Priya_Sharma_Resume.pdf",
        "resume_text": (
            "Priya Sharma — B.Tech CSE (2027)\n"
            "Skills: Python, FastAPI, React, PostgreSQL, Redis, Git\n"
            "Projects:\n"
            "1. QuickCart E-Commerce API: Built REST APIs with FastAPI & PostgreSQL; added caching to speed up product catalog queries.\n"
            "2. Campus Notes Search: Implemented keyword search and user authentication for 1,200+ students."
        ),
        "jd_text": (
            "Software Engineer Intern (Backend)\n"
            "Requirements:\n"
            "- Strong fundamentals in Python/Node.js, REST API design, and SQL query optimization (indexing).\n"
            "- Experience with caching strategies (Redis) and handling high-concurrency edge cases.\n"
            "- Familiarity with Docker, CI/CD pipelines, and clear technical communication."
        ),
        "seed_memory": [
            {"skill_or_topic": "Python & FastAPI", "mastery_score": 86, "times_tested": 3, "is_recurring_gap": False, "last_feedback": "Strong API design fundamentals."},
            {"skill_or_topic": "PostgreSQL Indexing", "mastery_score": 74, "times_tested": 2, "is_recurring_gap": False, "last_feedback": "Good EXPLAIN ANALYZE awareness; review composite index order."},
            {"skill_or_topic": "Redis Caching", "mastery_score": 78, "times_tested": 2, "is_recurring_gap": False, "last_feedback": "Explain cache stampede mitigation under burst traffic."},
            {"skill_or_topic": "Docker & CI/CD", "mastery_score": 42, "times_tested": 2, "is_recurring_gap": True, "last_feedback": "Missing multi-stage Dockerfile and automated CI test gates."},
        ],
        "seed_sessions": [
            {"date": "2026-12-04T10:00:00+00:00", "target_role": "Backend Intern", "round_type": "Technical", "ats_score": 70, "peak_difficulty": 3, "overall_score": 68, "verdict": "Lean Hire"},
            {"date": "2026-12-09T10:00:00+00:00", "target_role": "SDE Intern", "round_type": "Mixed", "ats_score": 72, "peak_difficulty": 3, "overall_score": 72, "verdict": "Lean Hire"},
            {"date": "2026-12-14T10:00:00+00:00", "target_role": "Backend Intern", "round_type": "Technical", "ats_score": 74, "peak_difficulty": 4, "overall_score": 78, "verdict": "Lean Hire"},
        ],
        "seed_prep_tasks": [
            {"priority": "High", "title": "Quantify resume projects with latency metrics", "description": "Prepare concrete p95 latency and throughput numbers for QuickCart Redis caching.", "is_completed": True},
            {"priority": "High", "title": "Close JD Gap: Docker & GitHub Actions CI/CD", "description": "Write a multi-stage Dockerfile for FastAPI and run pytest automatically on PRs.", "is_completed": False},
            {"priority": "Medium", "title": "Review cache stampede & concurrency edge cases", "description": "Practice explaining distributed locks and stale-while-revalidate patterns.", "is_completed": False},
        ],
    },
    "arjun": {
        "slug": "arjun",
        "uuid": str(uuid.uuid5(uuid.NAMESPACE_DNS, "preppulse-demo-arjun")),
        "email": "arjun.demo@preppulse.local",
        "full_name": "Arjun Reddy",
        "initials": "AR",
        "target_role": "ML Engineer Intern",
        "role_tag": "ML Engineer Intern • B.Tech AI & DS",
        "resume_file": "Arjun_Reddy_ML.pdf",
        "resume_text": (
            "Arjun Reddy — B.Tech AI & Data Science (2027)\n"
            "Skills: Python, PyTorch, Scikit-learn, FastAPI, SQL, Pandas\n"
            "Projects:\n"
            "1. Crop Disease Vision Classifier: Fine-tuned ResNet50 on 12,000 leaf images achieving 93% validation accuracy.\n"
            "2. Resume Matcher RAG: Built semantic search pipeline using embeddings and cosine similarity."
        ),
        "jd_text": (
            "Machine Learning Intern\n"
            "Requirements:\n"
            "- Strong Python, PyTorch, model evaluation metrics (precision/recall, F1), and data leakage prevention.\n"
            "- Ability to serve models behind low-latency APIs (FastAPI, quantization, batching).\n"
            "- Experience with Docker and experiment tracking (MLflow/W&B)."
        ),
        "seed_memory": [
            {"skill_or_topic": "PyTorch & Fine-Tuning", "mastery_score": 88, "times_tested": 2, "is_recurring_gap": False, "last_feedback": "Solid transfer learning workflow."},
            {"skill_or_topic": "Eval Metrics & Leakage", "mastery_score": 81, "times_tested": 2, "is_recurring_gap": False, "last_feedback": "Clear split hygiene."},
            {"skill_or_topic": "Inference Optimization", "mastery_score": 54, "times_tested": 1, "is_recurring_gap": True, "last_feedback": "Need concrete batching and quantization benchmarks."},
            {"skill_or_topic": "MLOps & Docker", "mastery_score": 48, "times_tested": 2, "is_recurring_gap": True, "last_feedback": "Missing experiment tracking & containerization details."},
        ],
        "seed_sessions": [
            {"date": "2026-12-02T10:00:00+00:00", "target_role": "ML Intern", "round_type": "Technical", "ats_score": 68, "peak_difficulty": 3, "overall_score": 71, "verdict": "Lean Hire"},
            {"date": "2026-12-11T10:00:00+00:00", "target_role": "Applied AI Intern", "round_type": "Mixed", "ats_score": 74, "peak_difficulty": 4, "overall_score": 80, "verdict": "Strong Hire"},
        ],
        "seed_prep_tasks": [
            {"priority": "High", "title": "Benchmark ONNX & dynamic batching latency", "description": "Measure CPU vs GPU inference times for your ResNet50 classifier.", "is_completed": False},
            {"priority": "High", "title": "Explain class-imbalance metrics clearly", "description": "Contrast ROC-AUC vs PR-AUC when minority classes matter.", "is_completed": True},
            {"priority": "Medium", "title": "Add MLflow tracking to training script", "description": "Log hyperparameters and artifacts to close the MLOps JD gap.", "is_completed": False},
        ],
    },
    "meera": {
        "slug": "meera",
        "uuid": str(uuid.uuid5(uuid.NAMESPACE_DNS, "preppulse-demo-meera")),
        "email": "meera.demo@preppulse.local",
        "full_name": "Meera Nair",
        "initials": "MN",
        "target_role": "Frontend Engineer Intern",
        "role_tag": "Frontend Engineer Intern • B.Tech IT",
        "resume_file": "Meera_Nair_Frontend.pdf",
        "resume_text": (
            "Meera Nair — B.Tech Information Technology (2027)\n"
            "Skills: TypeScript, React, Next.js, Tailwind CSS, REST APIs, Git\n"
            "Projects:\n"
            "1. Live Event Ticketing UI: Built responsive seat picker and checkout flow in React & TypeScript.\n"
            "2. StudySync Planner: Created offline-capable Kanban board with keyboard shortcuts."
        ),
        "jd_text": (
            "Frontend Engineer Intern\n"
            "Requirements:\n"
            "- Deep knowledge of React rendering lifecycle, TypeScript, accessibility (ARIA), and state management.\n"
            "- Performance profiling (Core Web Vitals, memoization, code splitting).\n"
            "- Unit and integration testing with Vitest or Playwright."
        ),
        "seed_memory": [
            {"skill_or_topic": "React & TypeScript", "mastery_score": 91, "times_tested": 3, "is_recurring_gap": False, "last_feedback": "Strong component composition and type safety."},
            {"skill_or_topic": "Web Performance", "mastery_score": 82, "times_tested": 2, "is_recurring_gap": False, "last_feedback": "Good LCP/CLS explanation."},
            {"skill_or_topic": "Accessibility (ARIA)", "mastery_score": 76, "times_tested": 2, "is_recurring_gap": False, "last_feedback": "Cover keyboard focus trapping in dialogs."},
            {"skill_or_topic": "Automated Testing", "mastery_score": 51, "times_tested": 2, "is_recurring_gap": True, "last_feedback": "Add Playwright E2E coverage for race conditions."},
        ],
        "seed_sessions": [
            {"date": "2026-11-28T10:00:00+00:00", "target_role": "Frontend Intern", "round_type": "Technical", "ats_score": 72, "peak_difficulty": 3, "overall_score": 74, "verdict": "Lean Hire"},
            {"date": "2026-12-06T10:00:00+00:00", "target_role": "UI Engineer Intern", "round_type": "Behavioral", "ats_score": 76, "peak_difficulty": 4, "overall_score": 79, "verdict": "Lean Hire"},
            {"date": "2026-12-15T10:00:00+00:00", "target_role": "Frontend Intern", "round_type": "Technical", "ats_score": 81, "peak_difficulty": 5, "overall_score": 85, "verdict": "Strong Hire"},
        ],
        "seed_prep_tasks": [
            {"priority": "High", "title": "Write Playwright E2E test for checkout flow", "description": "Cover seat selection race conditions and error states.", "is_completed": False},
            {"priority": "Medium", "title": "Audit Core Web Vitals on ticketing app", "description": "Practice explaining LCP, CLS, and React re-render profiling.", "is_completed": True},
            {"priority": "Medium", "title": "Review ARIA keyboard navigation patterns", "description": "Prepare examples of focus traps and screen-reader announcements.", "is_completed": False},
        ],
    },
}


def resolve_user_uuid(user_id: str) -> tuple[str, dict | None]:
    """Map demo slugs ('priya', 'arjun', 'meera') or UUIDs to a valid UUID string."""
    clean = (user_id or "priya").strip()
    if clean.lower() in DEMO_USERS:
        demo = DEMO_USERS[clean.lower()]
        return demo["uuid"], demo
    try:
        parsed = uuid.UUID(clean)
        for demo in DEMO_USERS.values():
            if demo["uuid"] == str(parsed):
                return str(parsed), demo
        return str(parsed), None
    except ValueError:
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"preppulse-user-{clean}")), None
