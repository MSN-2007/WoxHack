"""Read prompts and the file edits that answered them.

Sources:
  * AI coding tool sessions stored as JSON lines under ~/.claude/projects/<encoded folder>/
    (one object per line: user prompts, assistant replies and their file-writing tool calls).
  * git history as a fallback (commit message and changed lines).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

WRITE_TOOLS = {"Write", "Edit", "MultiEdit", "NotebookEdit", "str_replace_based_edit_tool"}
NOISE = re.compile(r"^\s*(<(command-|local-command|system-reminder|task-notification|side-sessions)|"
                   r"This session is being continued|\[Request interrupted|Caveat:)")


@dataclass
class Edit:
    file: str            # path relative to the project folder, with forward slashes
    text: str            # what was written (new content, replacement text or the command)
    at: str
    via: str             # Write, Edit, shell ...


@dataclass
class Prompt:
    text: str
    at: str
    session: str
    edits: list[Edit] = field(default_factory=list)

    @property
    def files(self) -> list[str]:
        return sorted({e.file for e in self.edits})


def history_dir(project: Path) -> Path:
    """The tool stores each project's sessions in a folder named after the project path."""
    encoded = re.sub(r"[^A-Za-z0-9]", "-", str(project.resolve()))
    return Path(os.path.expanduser("~")) / ".claude" / "projects" / encoded


def _prompt_text(message: dict) -> str | None:
    content = message.get("content")
    if isinstance(content, str):
        text = content
    elif isinstance(content, list):
        if any(isinstance(c, dict) and c.get("type") == "tool_result" for c in content):
            return None
        text = "\n".join(c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") == "text")
    else:
        return None
    text = re.sub(r"</?pasted_content[^>]*>", "", text).strip()
    if not text or NOISE.match(text):
        return None
    return text


def _relative(path: str, project: Path) -> str | None:
    try:
        p = Path(path)
        rel = p.resolve().relative_to(project.resolve()) if p.is_absolute() else p
        return rel.as_posix()
    except (ValueError, OSError):
        return None


def _edits(block: dict, project: Path, at: str, known: list[str]) -> list[Edit]:
    name, args = block.get("name", ""), block.get("input") or {}
    if name in WRITE_TOOLS and args.get("file_path"):
        rel = _relative(args["file_path"], project)
        if not rel:
            return []
        if name == "MultiEdit":
            text = "\n".join(e.get("new_string", "") for e in args.get("edits", []))
        else:
            text = args.get("content") or args.get("new_string") or args.get("new_source") or ""
        return [Edit(rel, text, at, name)]
    if name in ("Bash", "PowerShell") and args.get("command"):
        cmd = args["command"]
        if not re.search(r"(>|write|replace|sed -i|Set-Content|Out-File|open\([^)]*['\"]w)", cmd):
            return []
        return [Edit(f, cmd, at, "shell") for f in known if f in cmd]
    return []


_CACHE: dict[tuple, list[Prompt]] = {}


def load_sessions(project: Path, known_files: list[str]) -> list[Prompt]:
    """Every prompt in the project's sessions, oldest first, with the edits made in reply."""
    folder = history_dir(project)
    stamp = tuple((p.name, p.stat().st_mtime) for p in sorted(folder.glob("*.jsonl"))) if folder.is_dir() else ()
    key = (str(project.resolve()), stamp, len(known_files))
    if key not in _CACHE:
        _CACHE.clear()
        _CACHE[key] = _load(project, folder, known_files)
    return _CACHE[key]


def _load(project: Path, folder: Path, known_files: list[str]) -> list[Prompt]:
    prompts: list[Prompt] = []
    if not folder.is_dir():
        return prompts
    for path in sorted(folder.glob("*.jsonl")):
        current: Prompt | None = None
        with path.open(encoding="utf-8", errors="replace") as fh:
            for line in fh:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                kind = entry.get("type")
                if kind == "user" and not entry.get("isMeta") and not entry.get("isSidechain"):
                    text = _prompt_text(entry.get("message") or {})
                    if text:
                        current = Prompt(text, entry.get("timestamp", ""), path.stem)
                        prompts.append(current)
                elif kind == "assistant" and current is not None:
                    for block in (entry.get("message") or {}).get("content") or []:
                        if isinstance(block, dict) and block.get("type") == "tool_use":
                            current.edits += _edits(block, project, entry.get("timestamp", ""), known_files)
    return prompts


def git_origin(project: Path, file: str, start: int, end: int) -> dict | None:
    """Fallback: the last commit that touched these lines."""
    if not (project / ".git").exists():
        return None
    try:
        out = subprocess.run(["git", "-C", str(project), "log", "-1", "--format=%H%x1f%aI%x1f%s%x1f%b",
                              "-L", f"{start},{end}:{file}", "--no-patch"],
                             capture_output=True, text=True, timeout=20, encoding="utf-8", errors="replace")
    except (OSError, subprocess.SubprocessError):
        return None
    parts = out.stdout.strip().split("\x1f")
    if out.returncode != 0 or len(parts) < 3:
        return None
    return {"commit": parts[0][:7], "at": parts[1], "message": (parts[2] + ("\n" + parts[3] if len(parts) > 3 and parts[3].strip() else "")).strip()}
