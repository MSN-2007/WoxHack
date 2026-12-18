"""The fix prompt: a ready-to-paste request for an AI coding tool, built from the bug record."""
from __future__ import annotations


def fix_prompt(bug: dict) -> str:
    endpoint = bug.get("endpoint")
    where = bug["location"] + (f" (API: {endpoint})" if endpoint and endpoint != bug["location"] else "")
    steps = "\n".join(f"{n}. {s}" for n, s in enumerate(bug["steps"], 1))
    expected = bug["expected"].rstrip(".")
    lowered = expected[:1].lower() + expected[1:]
    return (f"Bug in my web app: {bug['title']}\n\n"
            f"Where: {where}\n"
            f"Steps to reproduce:\n{steps}\n"
            f"Expected: {bug['expected']}\n"
            f"Actual: {bug['actual']}\n\n"
            f"Please fix this so that {lowered}. Validate on the server as well as in the\n"
            f"page, so the API rejects the same bad input. Don't change unrelated code.\n"
            f"After the fix, I'll re-test with BreakMyApp using the same steps.")
