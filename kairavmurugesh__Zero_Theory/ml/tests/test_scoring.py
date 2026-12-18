from ml.scoring import score_predictions


def test_pneumothorax_can_be_critical():
    result = score_predictions({
        "Pneumothorax": 0.91,
        "Edema": 0.20,
        "Effusion": 0.10,
        "Consolidation": 0.15,
    })

    assert result["top_finding"] == "Pneumothorax"
    assert result["priority_tier"] == "CRITICAL"


def test_effusion_is_capped_at_medium():
    result = score_predictions({
        "Pneumothorax": 0.10,
        "Edema": 0.15,
        "Effusion": 0.95,
        "Consolidation": 0.20,
    })

    assert result["top_finding"] == "Effusion"
    assert result["priority_tier"] == "MEDIUM"
    assert result["urgency_score"] <= 74


def test_highest_urgency_wins():
    result = score_predictions({
        "Pneumothorax": 0.65,
        "Edema": 0.90,
        "Effusion": 0.70,
        "Consolidation": 0.20,
    })

    assert result["top_finding"] == "Edema"
    assert result["priority_tier"] == "MEDIUM"


def test_low_scores_remain_low():
    result = score_predictions({
        "Pneumothorax": 0.10,
        "Edema": 0.10,
        "Effusion": 0.10,
        "Consolidation": 0.10,
    })

    assert result["top_finding"] == "No prioritized finding"
    assert result["priority_tier"] == "LOW"