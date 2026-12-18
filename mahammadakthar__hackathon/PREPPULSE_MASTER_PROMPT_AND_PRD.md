# PrepPulse — Master Build Prompt & Product Requirements Document (PRD)

**Project:** Adaptive Mock Interview Agent (Hackathon Track 1.7)
**Stack:** Next.js 15 (App Router + Tailwind) + FastAPI (Python) + LiveKit Agents (Voice + RPC) + Supabase (PostgreSQL, Auth, Storage) + Gemini LLM

## Architecture Overview

1. **Entry & Auth (`/`)**: Sculptural monochrome obsidian hero with white pill CTA **"Enter Interview Engine"** routing directly to `/setup`, plus Supabase Auth / quick demo profile switcher.
2. **Setup & ATS Analysis (`/setup`)**: Upload Resume (`.pdf`, `.txt`, `.md`) or paste text, paste target JD, select Round Type (`Technical`, `Behavioral`, `Mixed`) & Scope (`Combined (4)` or `Single Drill`), or click **One-Click Demo Preset**. `POST /api/analyze` computes ATS Match Score, Matched Keywords, Missing Keywords, Extracted Projects, and a 4-Topic Queue.
3. **Live Voice Interview Room (`/interview/[sessionId]`)**: Connects to LiveKit Cloud via `@livekit/components-react` (`POST /api/livekit-token`), while the Python `livekit-agents` worker runs `Deepgram Nova-3 STT -> Gemini 2.5 Flash LLM -> Cartesia Sonic-3 TTS` and executes `@function_tool record_answer_and_adapt` after every turn, persisting to `interview_turns` and broadcasting `agent_state` JSON over the LiveKit Data Channel. Includes built-in text fallback, scratchpad, and toggleable **Judge Mode (Agent Brain)**.
4. **Rubric Report (`/report/[sessionId]`)**: `POST /api/report` grades all transcript turns against the JD and `missing_keywords`, displaying Overall Score, Hiring Verdict, 5-dimension Radar Chart, verbatim Question-by-Question Critiques with Stronger Framing rewrites, and interactive Prep Plan tasks persisted to `prep_tasks` and `candidate_memory`.
5. **Dynamic Dashboard (`/dashboard`)**: `GET /api/dashboard/{user_id}` loads live KPIs, Score Progression chart, Recent Sessions table, Skill Readiness bars from `candidate_memory`, and synced Active Prep Plan checkboxes.
