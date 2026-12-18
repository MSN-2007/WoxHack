"""Unit tests for silver-layer heuristics.

These use short synthetic strings to test rules only. They are not used as
evaluation data; real papers are used for that.
"""
from equationatlas.layers.silver.clean import (
    detect_heading,
    find_limitation_candidates,
    is_equation,
    normalise_block,
    segment,
)


def test_heading_detection_handles_numbering_and_case():
    assert detect_heading("1. Introduction") == "introduction"
    assert detect_heading("ABSTRACT") == "abstract"
    assert detect_heading("Limitations and Future Work") == "limitations"


def test_sentence_is_not_mistaken_for_heading():
    assert detect_heading("Results show that the model improves.") is None


def test_equation_detection():
    assert is_equation("E = mc^2 + x_1")
    assert not is_equation("This sentence has no math at all.")


def test_hyphenated_line_break_is_rejoined():
    assert normalise_block("gra-\nph based") == ["graph based"]


def test_limitation_candidate_found_with_page_and_section():
    paragraphs = [{
        "para_id": "p1", "page": 7, "section": "discussion",
        "text": "A limitation of this work is that it only uses English data. Results are good.",
    }]
    found = find_limitation_candidates(paragraphs)
    assert len(found) == 1
    assert found[0]["page"] == 7
    assert "limitation" in found[0]["cues"]


def test_segment_separates_sections_and_drops_duplicate_paragraphs():
    pages = [{
        "page": 1,
        "blocks": [["Abstract"], ["The method is simple."]],
    }, {
        "page": 2,
        "blocks": [["2 Methods"], ["The method is simple."]],
    }]
    sections, paragraphs, equations = segment(pages, "doc_test")
    assert [s["section"] for s in sections] == ["abstract", "methodology"]
    assert len(paragraphs) == 1  # duplicate text removed
    assert paragraphs[0]["section"] == "abstract"
    assert equations == []
