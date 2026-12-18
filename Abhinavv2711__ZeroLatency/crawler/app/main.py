from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from typing import List, Any, Dict
from pathlib import Path
from .crawler import crawl_site

app = FastAPI(title="RedRoom Crawler Service")

SCREENSHOTS_DIR = Path(__file__).resolve().parent.parent / "screenshots"
SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/screenshots", StaticFiles(directory=str(SCREENSHOTS_DIR)), name="screenshots")


class CrawlRequest(BaseModel):
    target_url: str
    risk_checklist: List[Any] = Field(default_factory=list)


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/crawl")
async def crawl(request: CrawlRequest) -> Dict[str, Any]:
    if not request.target_url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="target_url must start with http:// or https://")
    try:
        result = await crawl_site(request.target_url, request.risk_checklist)
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"crawl failed: {exc}") from exc
