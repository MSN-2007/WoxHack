from datetime import datetime, timezone
import os

from dotenv import load_dotenv
from google import genai

from schemas import (
    CandidateProfile,
    InterviewPlan,
    InterviewSession,
    InterviewTurn,
    TurnEvaluation,
)
from evaluation import evaluate_answer


def create_interview_session(
    job_role: str,
    duration_minutes: int,
) -> InterviewSession:
    """Create a new interview session with the selected duration."""

    return InterviewSession(
        job_role=job_role,
        duration_minutes=duration_minutes,
    )

def start_interview_session(session: InterviewSession) -> InterviewSession:
    """Start the interview session and initialize its timer."""

    if session.status != "not_started":
        raise ValueError("Interview session has already been started.")

    session.started_at = datetime.now(timezone.utc)
    session.status = "in_progress"

    return session


def check_session_expiry(session: InterviewSession) -> bool:
    """Check whether the overall interview duration has expired."""

    if session.status != "in_progress" or session.started_at is None:
        raise ValueError("Interview session is not in progress.")

    elapsed_time = (
        datetime.now(timezone.utc) - session.started_at
    ).total_seconds()

    if elapsed_time >= session.duration_minutes * 60:
        session.status = "completed"
        session.completed_at = datetime.now(timezone.utc)
        return True

    return False


def generate_first_question(
    session: InterviewSession,
    candidate_profile: CandidateProfile,
    interview_plan: InterviewPlan,
) -> InterviewTurn:
    """Generate the first interview question using Gemini."""

    if session.status != "in_progress" or session.started_at is None:
        raise ValueError("The interview session has not been started.")

    if check_session_expiry(session):
        raise ValueError("Interview session time has expired.")
    if session.turns:
        raise ValueError("The interview session already has questions.")

    load_dotenv()

    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL")

    if not api_key or not model:
        raise ValueError("Gemini API key or model is missing.")

    if not interview_plan.topics:
        raise ValueError("Interview plan has no topics.")

    first_topic = interview_plan.topics[0]

    client = genai.Client(api_key=api_key)

    prompt = f"""
    You are a professional technical interviewer.

    Candidate profile:
    {candidate_profile.model_dump_json(indent=2)}

    Target job role:
    {interview_plan.job_role}

    Interview topic:
    {first_topic.name}

    Topic objective:
    {first_topic.objective}

    Difficulty:
    {first_topic.initial_difficulty}

    Generate exactly ONE interview question.

    Requirements:
    - Make it relevant to the candidate's background.
    - Assess the specified topic.
    - Match the requested difficulty.
    - Do not include the answer or explanations.
    - Return only the question.
    """

    response = client.models.generate_content(
        model=model,
        contents=prompt,
    )

    question = (response.text or "").strip()

    if not question:
        raise RuntimeError("Gemini returned an empty question.")

    turn = InterviewTurn(
        turn_number=1,
        topic=first_topic.name,
        question=question,
        question_type="main",
        difficulty=first_topic.initial_difficulty,
        response_time_limit_seconds=get_response_time_limit(
            "main",
            first_topic.initial_difficulty,
        ),
    )

    session.turns.append(turn)

    return turn

def generate_next_question(
    session: InterviewSession,
    candidate_profile: CandidateProfile,
    interview_plan: InterviewPlan,
    next_difficulty: str,
) -> InterviewTurn:
    """Generate the next main interview question."""

    if session.status != "in_progress":
        raise ValueError("Interview session is not in progress.")
    if check_session_expiry(session):
        raise ValueError("Interview session time has expired.")
    if not session.turns:
        raise ValueError("No previous question exists in this session.")

    if any(turn.response_status == "pending" for turn in session.turns):
        raise ValueError("The previous question has not been answered.")

    if next_difficulty not in ["easy", "medium", "hard"]:
        raise ValueError("Invalid difficulty level.")

    next_topic = select_next_topic(interview_plan, session)

    load_dotenv()

    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL")

    if not api_key or not model:
        raise ValueError("Gemini API key or model is missing.")

    conversation_history = "\n".join(
        f"Question: {turn.question}\nAnswer: {turn.answer or 'No answer'}"
        for turn in session.turns
    )

    client = genai.Client(api_key=api_key)

    prompt = f"""
    You are a professional technical interviewer.

    Candidate profile:
    {candidate_profile.model_dump_json(indent=2)}

    Target job role:
    {interview_plan.job_role}

    Next interview topic:
    {next_topic.name}

    Topic objective:
    {next_topic.objective}

    Difficulty:
    {next_difficulty}

    Previous conversation:
    {conversation_history}

    Generate exactly ONE new main interview question.

    Requirements:
    - Assess the selected topic.
    - Match the requested difficulty.
    - Consider the previous conversation.
    - Do not repeat previous questions.
    - Do not include answers or explanations.
    - Return only the question.
    """

    response = client.models.generate_content(
        model=model,
        contents=prompt,
    )

    question = (response.text or "").strip()

    if not question:
        raise RuntimeError("Gemini returned an empty question.")

    turn = InterviewTurn(
        turn_number=len(session.turns) + 1,
        topic=next_topic.name,
        question=question,
        question_type="main",
        difficulty=next_difficulty,
        response_time_limit_seconds=get_response_time_limit(
            "main",
            next_difficulty,
        ),
    )

    session.turns.append(turn)

    return turn

def generate_follow_up_question(
    session: InterviewSession,
    candidate_profile: CandidateProfile,
    original_turn: InterviewTurn,
    evaluation: TurnEvaluation,
    next_difficulty: str,
) -> InterviewTurn:
    """Generate a contextual follow-up for an original main question."""

    if session.status != "in_progress":
        raise ValueError("Interview session is not in progress.")

    parent_turn = next(
        (
            turn for turn in session.turns
            if turn.question_id == original_turn.question_id
        ),
        None,
    )

    if parent_turn is None:
        raise ValueError("Original question not found in this session.")

    if parent_turn.question_type != "main":
        raise ValueError("Follow-ups must reference an original main question.")

    if parent_turn.response_status != "answered" or not parent_turn.answer:
        raise ValueError("Original question has not been answered.")

    if evaluation.question_id != parent_turn.question_id:
        raise ValueError("Evaluation does not match the original question.")

    if next_difficulty not in ["easy", "medium", "hard"]:
        raise ValueError("Invalid difficulty level.")

    follow_up_count = sum(
        1 for turn in session.turns
        if turn.question_type == "follow_up"
        and turn.parent_question_id == parent_turn.question_id
    )

    if follow_up_count >= 2:
        raise ValueError("Maximum follow-ups reached for this question.")

    if check_session_expiry(session):
        raise ValueError("Interview session time has expired.")

    load_dotenv()

    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL")

    if not api_key or not model:
        raise ValueError("Gemini API key or model is missing.")

    client = genai.Client(api_key=api_key)

    prompt = f"""
    You are a professional technical interviewer.

    Candidate profile:
    {candidate_profile.model_dump_json(indent=2)}

    Original question:
    {parent_turn.question}

    Candidate's answer:
    {parent_turn.answer}

    Topic:
    {parent_turn.topic}

    Evaluation score:
    {evaluation.score}

    Feedback:
    {evaluation.feedback}

    Strengths:
    {evaluation.strengths}

    Improvements:
    {evaluation.improvements}

    Follow-up difficulty:
    {next_difficulty}

    Generate exactly ONE contextual follow-up question.

    Requirements:
    - Probe a specific gap in the candidate's answer.
    - Stay on the original topic.
    - Match the requested difficulty.
    - Do not repeat the original question.
    - Return only the question.
    """

    response = client.models.generate_content(
        model=model,
        contents=prompt,
    )

    question = (response.text or "").strip()

    if not question:
        raise RuntimeError("Gemini returned an empty follow-up question.")

    turn = InterviewTurn(
        turn_number=len(session.turns) + 1,
        parent_question_id=parent_turn.question_id,
        topic=parent_turn.topic,
        question=question,
        question_type="follow_up",
        difficulty=next_difficulty,
        response_time_limit_seconds=get_response_time_limit(
            "follow_up",
            next_difficulty,
        ),
    )

    session.turns.append(turn)

    return turn



def record_answer(
    session: InterviewSession,
    question_id: str,
    answer: str,
) -> InterviewSession:
    """Record a candidate's answer and response duration."""
    if check_session_expiry(session):
        raise ValueError("Interview session time has expired.")
    if not answer or not answer.strip():
        raise ValueError("Answer cannot be empty.")

    for turn in session.turns:
        if turn.question_id == question_id:
            if turn.response_status != "pending":
                raise ValueError("This question has already been answered or timed out.")

            elapsed = (
                datetime.now(timezone.utc) - turn.asked_at
            ).total_seconds()

            turn.answer = answer.strip()
            turn.response_duration_seconds = max(0, elapsed)

            if elapsed >= turn.response_time_limit_seconds:
                turn.response_status = "timed_out"
            else:
                turn.response_status = "answered"

            turn.answered_at = datetime.now(timezone.utc)

            return session

    raise ValueError("Question ID not found in this session.")


def mark_question_timeout(
    session: InterviewSession,
    question_id: str,
    partial_answer: str | None = None,
) -> InterviewSession:
    """Mark a question as timed out while preserving any partial answer."""
    if check_session_expiry(session):
        raise ValueError("Interview session time has expired.")
    for turn in session.turns:
        if turn.question_id == question_id:
            if turn.response_status != "pending":
                raise ValueError("This question has already been answered or timed out.")

            elapsed = (
                datetime.now(timezone.utc) - turn.asked_at
            ).total_seconds()

            turn.response_status = "timed_out"
            turn.response_duration_seconds = max(0, elapsed)
            turn.answer = (
                partial_answer.strip()
                if partial_answer and partial_answer.strip()
                else None
            )

            return session

    raise ValueError("Question ID not found in this session.")



def adjust_difficulty(
    current_difficulty: str,
    score: float,
) -> str:
    """Adjust interview difficulty based on the candidate's score."""

    difficulty_levels = ["easy", "medium", "hard"]

    if current_difficulty not in difficulty_levels:
        raise ValueError("Invalid difficulty level.")

    if isinstance(score, bool) or not isinstance(score, (int, float)):
        raise ValueError("Score must be a number between 0 and 100.")

    if not 0 <= score <= 100:
        raise ValueError("Score must be a number between 0 and 100.")

    current_index = difficulty_levels.index(current_difficulty)

    if score < 40:
        next_index = max(0, current_index - 1)
    elif score >= 75:
        next_index = min(2, current_index + 1)
    else:
        next_index = current_index

    return difficulty_levels[next_index]


def get_response_time_limit(
    question_type: str,
    difficulty: str,
) -> int:
    """Return the response time limit in seconds."""

    time_limits = {
        "main": {
            "easy": 60,
            "medium": 120,
            "hard": 180,
        },
        "follow_up": {
            "easy": 45,
            "medium": 60,
            "hard": 90,
        },
    }

    if question_type not in time_limits:
        raise ValueError("Invalid question type.")

    if difficulty not in time_limits[question_type]:
        raise ValueError("Invalid difficulty level.")

    return time_limits[question_type][difficulty]


def select_next_topic(interview_plan: InterviewPlan, session: InterviewSession):
    """Select the next topic using priority-weighted question distribution."""

    if not interview_plan.topics:
        raise ValueError("Interview plan has no topics.")

    topic_names = [topic.name for topic in interview_plan.topics]

    if len(topic_names) != len(set(topic_names)):
        raise ValueError("Interview plan contains duplicate topic names.")

    priority_weights = {
        "high": 3,
        "medium": 2,
        "low": 1,
    }

    topic_counts = {
        topic.name: 0
        for topic in interview_plan.topics
    }

    for turn in session.turns:
        if turn.question_type == "main" and turn.topic in topic_counts:
            topic_counts[turn.topic] += 1

    selected_topic = None
    lowest_ratio = float("inf")

    for topic in interview_plan.topics:
        weight = priority_weights[topic.priority]
        ratio = topic_counts[topic.name] / weight

        if ratio < lowest_ratio:
            lowest_ratio = ratio
            selected_topic = topic

    return selected_topic


def evaluate_and_adjust_difficulty(
    turn: InterviewTurn,
    answer: str,
) -> tuple[TurnEvaluation, str]:
    """Evaluate an answer and determine the next difficulty level."""

    evaluation = evaluate_answer(
        question_id=turn.question_id,
        question=turn.question,
        answer=answer,
        topic=turn.topic,
        difficulty=turn.difficulty,
    )

    next_difficulty = adjust_difficulty(
        current_difficulty=turn.difficulty,
        score=evaluation.score,
    )

    return evaluation, next_difficulty
