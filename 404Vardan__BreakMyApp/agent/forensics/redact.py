"""Hide anything that looks like a secret before a prompt is shown."""
from __future__ import annotations

import re

PATTERNS = [
    re.compile(r"(?i)\b(api[_-]?key|secret|token|password|passwd|pwd|auth|bearer)\b(\s*[:=]\s*|\s+)['\"]?[^\s'\"]{6,}"),
    re.compile(r"\b(sk|pk|rk|ghp|gho|ghs|hf|xox[abp])[-_][A-Za-z0-9_\-]{12,}"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}"),   # JWT
    re.compile(r"(?m)^[A-Z][A-Z0-9_]{2,}=\S{6,}$"),                                       # .env lines
    re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"),                                                # e-mail addresses
    re.compile(r"\b[A-Za-z0-9+/_\-]{32,}={0,2}"),                                          # long random strings
]


def redact(text: str) -> str:
    for p in PATTERNS:
        text = p.sub(lambda m: (m.group(1) + m.group(2) + "[hidden]") if p is PATTERNS[0] else "[hidden]", text)
    return text
