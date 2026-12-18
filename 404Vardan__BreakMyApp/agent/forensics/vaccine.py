"""Vaccinate Your AI: add one lasting rule to the project's AI instructions file, only on a click."""
from __future__ import annotations

from datetime import date
from pathlib import Path

from .history import history_dir
from .knowledge import VACCINES

HEADING = "## Rules learned from BreakMyApp"
# Instruction files AI coding tools read at the start of every session, most specific first.
CANDIDATES = [("CLAUDE.md", "Read at the start of every session"),
              ("AGENTS.md", "Read by most AI coding tools"),
              (".cursor/rules/breakmyapp.mdc", "Cursor project rules"),
              (".github/copilot-instructions.md", "Copilot instructions"),
              (".windsurfrules", "Windsurf rules")]


def instructions_file(project: Path) -> tuple[str, str, bool]:
    for name, why in CANDIDATES:
        if (project / name).exists():
            return name, why, True
    if (project / ".cursor").is_dir():
        return ".cursor/rules/breakmyapp.mdc", "Cursor project rules", False
    if history_dir(project).is_dir():
        return "CLAUDE.md", "Read at the start of every session", False
    return "AGENTS.md", "Read by most AI coding tools", False


def proposal(project: Path, bug: dict) -> dict:
    sentence = VACCINES.get(bug["rule"])
    file, why, exists = instructions_file(project)
    current = (project / file).read_text(encoding="utf-8", errors="replace") if exists else ""
    line = f"- {sentence} (Learned from {bug.get('bug_no') or bug.get('id')}, {date.today():%d %b %Y})" if sentence else None
    already = bool(sentence and sentence in current)
    block = line if HEADING in current else f"{HEADING}\n{line}" if line else None
    return {"file": file, "why": why, "exists": exists, "sentence": sentence, "line": line,
            "preview": block, "already": already}


def apply(project: Path, bug: dict) -> dict:
    p = proposal(project, bug)
    if not p["sentence"]:
        raise ValueError("There is no lasting rule for this kind of bug")
    if p["already"]:
        return {**p, "added": False}
    path = project / p["file"]
    path.parent.mkdir(parents=True, exist_ok=True)
    text = path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""
    if HEADING in text:
        head, _, rest = text.partition(HEADING)
        lines = rest.split("\n")
        i = 1
        while i < len(lines) and lines[i].startswith("- "):
            i += 1
        lines.insert(i, p["line"])
        text = head + HEADING + "\n".join(lines)
    else:
        prefix = "---\nalwaysApply: true\n---\n\n" if p["file"].endswith(".mdc") and not text else ""
        text = (prefix + text.rstrip() + ("\n\n" if text.strip() else "") + f"{HEADING}\n{p['line']}\n")
    path.write_text(text, encoding="utf-8")
    return {**p, "added": True, "exists": True, "already": True}
