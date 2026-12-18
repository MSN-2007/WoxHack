"""Benchmark baseline runner stub for IdeaSiege dead-startup postmortem cases."""
from __future__ import annotations

import json
from pathlib import Path


CASES_DIR = Path(__file__).parent / "cases"


def load_cases() -> list[dict]:
    cases = []
    for path in sorted(CASES_DIR.glob("*.json")):
        cases.append(json.loads(path.read_text(encoding="utf-8")))
    return cases


def main() -> None:
    cases = load_cases()
    print(f"Loaded {len(cases)} benchmark case(s) from {CASES_DIR}:")
    for case in cases:
        print(f" - [{case['id']}] {case['name']} ({case['idea_type']})")
    print("Full automated benchmark scoring will be activated in Phase 3.")


if __name__ == "__main__":
    main()
