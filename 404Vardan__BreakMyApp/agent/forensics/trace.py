"""Find which prompt produced the code behind a bug, and what it didn't say."""
from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path

from .history import Prompt, git_origin, load_sessions
from .knowledge import CONSTRAINTS, TOPICS
from .redact import redact

SOURCE = {".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".php", ".rb", ".go", ".java", ".html", ".vue", ".svelte"}
SKIP = {"node_modules", ".venv", "venv", ".next", ".git", "dist", "build", "__pycache__", "artifacts", ".vercel"}
ROUTE_LINE = re.compile(r"""(@\w+\.(get|post|put|patch|delete|route)\(|\b(app|router|server)\.(get|post|put|patch|delete|all|route)\()\s*['"`]""", re.I)
MAX_FILES = 3000


def source_files(project: Path) -> list[Path]:
    out = []
    for path in project.rglob("*"):
        if len(out) >= MAX_FILES:
            break
        if path.suffix in SOURCE and not (SKIP & set(path.relative_to(project).parts)) and path.is_file():
            out.append(path)
    return out


def _path_regex(route: str) -> re.Pattern:
    """'/products/{id}' also matches '/products/{pid}', '/products/:id' and '/products/[id]'."""
    parts = []
    for seg in route.strip("/").split("/"):
        if re.fullmatch(r"\{[^}]*\}|:\w+|\[[^\]]*\]|\d+", seg):
            parts.append(r"(\{[^}/]*\}|:\w+|\[[^\]/]*\]|<[^>/]*>)")
        else:
            parts.append(re.escape(seg))
    return re.compile(r"""['"`]/""" + "/".join(parts) + r"""/?['"`]""")


def find_handler(project: Path, location: str, files: list[Path] | None = None) -> dict | None:
    """The file and lines of the code that serves this route."""
    method, _, route = location.partition(" ") if " " in location else ("", "", location)
    route = route.split("?")[0] or "/"
    pattern = _path_regex(route)
    best = None
    for path in files or source_files(project):
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        for i, line in enumerate(lines):
            if not (pattern.search(line) and ROUTE_LINE.search(line)):
                continue
            score = 2 if method and re.search(rf"\b{method}\b", line, re.I) else 1
            if best and best["score"] >= score:
                continue
            end = i + 1
            while end < len(lines) and end - i < 60:
                nxt = lines[end]
                if nxt and not nxt[0].isspace() and nxt[0] not in ")}]" and (ROUTE_LINE.search(nxt) or nxt.startswith(("@", "def ", "async def ", "class "))) and end > i + 1:
                    break
                end += 1
            while end > i + 1 and not lines[end - 1].strip():
                end -= 1
            best = {"file": path.relative_to(project).as_posix(), "start": i + 1, "end": end,
                    "code": "\n".join(lines[i:end]), "score": score}
    return best


def _distinctive(code: str) -> list[str]:
    return [ln.strip() for ln in code.splitlines() if len(ln.strip()) >= 18 and not ln.strip().startswith(("#", "//"))]


def missing_constraints(rule: str, prompt: str) -> tuple[list[str], list[str]]:
    said, missing = [], []
    for c in CONSTRAINTS.get(rule, []):
        (said if c["words"].search(prompt) else missing).append(c["text"])
    return said, missing


def patched_prompt(prompt: str, missing: list[str]) -> str:
    base = prompt.strip().rstrip(".")
    if not missing:
        return base + "."
    rules = " ".join(m.rstrip(".") + "." for m in missing)
    return f"{base}. {rules} Reject anything else with a clear error message."


def short(text: str, limit: int = 700) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text.strip())
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + " …"


def birth_prompt(project: Path, bug: dict, before: str | None = None) -> dict:
    """Trace one bug back to the prompt that wrote its code."""
    files = source_files(project)
    handler = None
    writes = [f"{c['method']} {c['path']}" for c in (bug.get("network") or [])
              if c.get("method") in ("POST", "PUT", "PATCH", "DELETE")]
    for loc in [writes[-1] if writes else None, bug.get("endpoint"), bug.get("location")]:
        if loc and (handler := find_handler(project, loc, files)):
            break
    result: dict = {"bug_id": bug.get("bug_no") or bug.get("id"), "rule": bug["rule"], "confidence": "Not found",
                    "source": None, "code": None, "prompt": None, "at": None, "said": [], "missing": [],
                    "patched": None}
    if handler:
        result["code"] = {k: handler[k] for k in ("file", "start", "end")}
    known = [f.relative_to(project).as_posix() for f in files]
    prompts = load_sessions(project, known)
    if before:
        prompts = [p for p in prompts if not p.at or p.at <= before]
    match: Prompt | None = None
    if handler and prompts:
        marks = _distinctive(handler["code"])
        best_hits = 0
        for p in prompts:
            for e in p.edits:
                if e.file != handler["file"]:
                    continue
                hits = sum(1 for m in marks if m in e.text)
                if hits >= max(2, min(4, len(marks) // 3)) and hits >= best_hits:
                    best_hits, match, result["confidence"] = hits, p, "Exact match"
        if match is None:
            touched = [p for p in prompts if handler["file"] in p.files]
            if touched:
                match, result["confidence"] = touched[-1], "Likely"
    if match:
        text = redact(match.text)
        result.update(source="AI coding tool session", prompt=short(text), at=match.at)
    elif handler:
        origin = git_origin(project, handler["file"], handler["start"], handler["end"])
        if origin:
            text = redact(origin["message"])
            result.update(source=f"From git history (commit {origin['commit']})", prompt=short(text),
                          at=origin["at"], confidence="Likely")
    if result["prompt"]:
        said, missing = missing_constraints(bug["rule"], result["prompt"])
        first_line = re.split(r"(?<=[.!?])\s|\n", result["prompt"].strip())[0][:300]
        result.update(said=said, missing=missing, patched=patched_prompt(first_line, missing))
    return result


# ------------------------------------------------------------------ before the attack

def risk_scan(project: Path) -> dict:
    """Prompts that touched money, accounts, data or forms without stating any limits."""
    files = source_files(project)
    known = [f.relative_to(project).as_posix() for f in files]
    prompts = load_sessions(project, known)
    route_re = re.compile(r"""['"`](/[\w\-/{}\[\]:<>.]*)['"`]""")
    routes_by_file: dict[str, list[str]] = {}
    for f in files:
        try:
            text = f.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        found = []
        for line in text.splitlines():
            if ROUTE_LINE.search(line):
                m = route_re.search(line)
                if m and m.group(1) not in found:
                    found.append(m.group(1))
        if found:
            routes_by_file[f.relative_to(project).as_posix()] = found

    risky, by_topic = [], {t: {"prompts": 0, "unguarded": 0} for t in TOPICS}
    for p in prompts:
        if not p.edits:
            continue
        topics, unguarded = [], []
        for topic, (touch, guard) in TOPICS.items():
            if re.search(touch, p.text, re.I):
                topics.append(topic)
                by_topic[topic]["prompts"] += 1
                if not re.search(guard, p.text, re.I):
                    unguarded.append(topic)
                    by_topic[topic]["unguarded"] += 1
        if unguarded:
            routes = sorted({r for f in p.files for r in routes_by_file.get(f, [])})
            routes = [r for r in routes if not r.startswith("/__")]
            risky.append({"prompt": short(redact(p.text), 240), "at": p.at, "topics": unguarded,
                          "files": p.files[:6], "routes": routes[:12]})
    risky.sort(key=lambda r: (-len(r["routes"]), r["at"] or ""), reverse=False)
    health = []
    for topic, n in by_topic.items():
        if n["prompts"]:
            health.append({"topic": topic, "prompts": n["prompts"], "unguarded": n["unguarded"],
                           "line": f"{n['unguarded']} of your {n['prompts']} prompts about {topic.lower()} never set any limits or checks."})
    return {"prompts": len(prompts), "with_edits": sum(1 for p in prompts if p.edits),
            "risky": risky[:40], "health": health,
            "risky_routes": sorted({r for x in risky for r in x["routes"]}),
            "scanned_at": datetime.now().isoformat(timespec="seconds")}
