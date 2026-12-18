"""Optional Gemini adapter. It adds polish, never judgement.

With no GEMINI_API_KEY, or when a call fails or is slow, every method returns None
(or a template) and the mission carries on. The LLM never decides what is a bug and
never changes steps, expected or actual values; its text is shown as "AI explanation".
"""
from __future__ import annotations

import json
import os
import urllib.request

URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class LLM:
    def __init__(self) -> None:
        self.key = os.getenv("GEMINI_API_KEY", "").strip()
        self.model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
        self.failed = False

    @property
    def available(self) -> bool:
        return bool(self.key) and not self.failed

    def _ask(self, prompt: str, timeout: float = 8.0) -> str | None:
        if not self.available:
            return None
        body = json.dumps({"contents": [{"parts": [{"text": prompt}]}],
                           "generationConfig": {"temperature": 0.3, "maxOutputTokens": 300}}).encode()
        request = urllib.request.Request(URL.format(model=self.model), data=body, method="POST",
                                         headers={"Content-Type": "application/json", "x-goog-api-key": self.key})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as resp:
                data = json.loads(resp.read())
            return data["candidates"][0]["content"]["parts"][0]["text"].strip() or None
        except Exception:
            self.failed = True  # don't slow the rest of the mission down with more failing calls
            return None

    def explain(self, bug: dict) -> str | None:
        """Two plain sentences for a non-technical founder. Facts come from the record only."""
        return self._ask(
            "Explain this verified bug to a non-technical app founder in at most two short sentences. "
            "Use only the facts given; do not add numbers, causes or fixes that are not stated.\n\n"
            f"Title: {bug['title']}\nWhere: {bug['location']}\nExpected: {bug['expected']}\n"
            f"Actual: {bug['actual']}\nImpact: {bug['impact']}")

    def summary(self, report: dict) -> str:
        counts = report["counts"]
        template = (f"BreakMyApp confirmed {counts['confirmed']} bug(s) on {report['target']}, each reproduced "
                    f"2/2 in a fresh browser; health score {report['health']['score']}/100.")
        if counts.get("suspected"):
            template += f" {counts['suspected']} more need a human look."
        return template
