
def prioritize_scans(scans: list[dict]) -> list[dict]:
    """
    Sort scans using the urgency score supplied by the ML model.
    The backend does not recalculate medical urgency.
    """
    return sorted(
        scans,
        key=lambda scan: (
            -(float(scan.get("urgency_score") or 0)),
            scan["created_at"]
        )
    )


def calculate_queue_comparison(
    fifo_rank: int,
    ai_rank: int,
    minutes_per_scan: int = 3
) -> dict:
    return {
        "fifo_rank": fifo_rank,
        "ai_rank": ai_rank,
        "rank_change": fifo_rank - ai_rank,
        "estimated_minutes_saved": max(
            0,
            (fifo_rank - ai_rank) * minutes_per_scan
        )
    }
