"""Screenshots, frames, traces and reports from the artifacts folder. Nothing outside it is served."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api/artifacts", tags=["artifacts"])
ALLOWED = {".png", ".jpg", ".jpeg", ".zip", ".json", ".md", ".mp4"}


@router.get("/{path:path}")
def artifact(path: str, request: Request) -> FileResponse:
    root = request.app.state.runs.artifact_dir.resolve()
    target = (root / path).resolve()
    if not target.is_relative_to(root) or target.suffix.lower() not in ALLOWED or not target.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(target)
