# HANDOFF.md — RedRoom AI (Adversarial War Room + Autonomous QA)

## 1. Folder Boundaries (STRICT)
Each agent MUST only create or modify files inside its assigned directory. Do NOT touch files outside your lane.

- **`/backend`** → **OpenCode** (FastAPI orchestrator, 3-agent war room, API fuzzer, SQLite/JSON state)
- **`/crawler`** → **Hermes** (Playwright headless browser, route/DOM mapper, console/network listener, screenshots)
- **`/frontend`** → **Freebuff** (React + Vite + Tailwind minimalist dashboard, live debate feed, route map, Break Report UI)
- **Root / Integration** → **Antigravity** (Owns `HANDOFF.md`, merges worktrees into `main`, wires Stage 1 → Stage 2)

## 2. Locked Ports & Runtime
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000`
- Crawler Service (called by Backend): `http://localhost:8001`
- Database/State: Local SQLite or `data/sessions.json` inside `/backend`
- Git Rule: Agents MUST NOT run `git push` or merge to `main`.

## 3. Shared API Contract (DO NOT RENAME FIELDS)

### A. Start a War Room Session (Stage 1: Idea/Architecture Stress-Test)
`POST http://localhost:8000/api/war-room/start`
Request:
{
  "project_name": "string",
  "idea_summary": "string",
  "target_url": "string (optional)",
  "api_spec_url": "string (optional)"
}

Response:
{
  "session_id": "string",
  "status": "debating",
  "hardened_score": 42,
  "rounds": [
    {
      "round": 1,
      "persona": "Red-Teamer | Systems Architect | Market Critic",
      "critique": "string",
      "severity": "critical | high | medium",
      "source_note": "string"
    }
  ],
  "risk_checklist": [
    {
      "id": "risk-1",
      "target": "string (route, API, or assumption)",
      "hypothesis": "string",
      "status": "pending | failed | passed"
    }
  ]
}

### B. Run Autonomous Surface Discovery & Adversarial QA (Stage 2 & 3)
`POST http://localhost:8000/api/qa/run`
Request:
{
  "session_id": "string",
  "target_url": "string",
  "risk_checklist": ["risk-1", "risk-2"]
}

Response:
{
  "session_id": "string",
  "hardened_score": 68,
  "discovered_routes": ["/login", "/dashboard", "/api/submit"],
  "bugs": [
    {
      "id": "bug-1",
      "title": "string",
      "severity": "critical | high | medium",
      "type": "ui | console | network | api_fuzz",
      "replay_steps": ["step 1", "step 2"],
      "evidence_log": "string",
      "screenshot_path": "/screenshots/bug-1.png",
      "status": "open | fixed"
    }
  ]
}

### C. Auto-Retest Single Bug (Stage 4: Break → Fix → Retest)
`POST http://localhost:8000/api/qa/retest`
Request:
{
  "session_id": "string",
  "bug_id": "bug-1"
}

Response:
{
  "bug_id": "bug-1",
  "status": "fixed | still_failing",
  "hardened_score": 91,
  "evidence_log": "string"
}

## 4. UI Design Rules (For Freebuff)
- Minimalist, high-contrast layout (clean white or crisp dark mode, zero fluff).
- Single primary flow: Input Form → Live War Room Feed → Discovered Routes + Break Report Cards → Hardened Score meter.
- Use native `fetch` (do not install `axios`).