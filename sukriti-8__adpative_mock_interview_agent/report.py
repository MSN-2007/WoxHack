
from schemas import InterviewSession


def generate_transcript(session: InterviewSession) -> str:
    """
    Generate a complete chronological text transcript
    of an interview session.
    """

    lines = []

    # Interview details
    lines.append("=" * 60)
    lines.append("MOCK INTERVIEW TRANSCRIPT")
    lines.append("=" * 60)
    lines.append(f"Session ID: {session.session_id}")
    lines.append(f"Job Role: {session.job_role}")
    lines.append(f"Started At: {session.started_at}")

    if session.completed_at:
        lines.append(f"Completed At: {session.completed_at}")

    lines.append(f"Status: {session.status}")
    lines.append("=" * 60)

    # Include every question and answer chronologically
    for turn in sorted(session.turns, key=lambda t: t.turn_number):

        lines.append("")
        lines.append(f"Turn {turn.turn_number}")
        lines.append(f"Topic: {turn.topic}")
        lines.append(f"Question Type: {turn.question_type}")
        lines.append(f"Difficulty: {turn.difficulty}")

        lines.append(f"\nInterviewer: {turn.question}")

        if turn.answer and turn.answer.strip():
            lines.append(f"Candidate: {turn.answer}")
        else:
            lines.append("Candidate: No answer provided.")

        lines.append("-" * 60)

    lines.append("")
    lines.append("END OF TRANSCRIPT")

    return "\n".join(lines)


def save_transcript(
    session: InterviewSession,
    file_path: str = "interview_transcript.txt",
) -> str:
    """
    Generate and save the interview transcript as a text file.
    """

    transcript = generate_transcript(session)

    with open(file_path, "w", encoding="utf-8") as file:
        file.write(transcript)

    return file_path
