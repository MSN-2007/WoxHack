# PrepPulse — Adaptive Mock Interview Agent

Full-stack monochrome obsidian Adaptive Mock Interview Agent built for **Hackathon Track 1.7**.

## Structure

- `frontend/` — Next.js 15 (App Router, TypeScript, Tailwind CSS, Recharts, `@livekit/components-react`, `@supabase/supabase-js`)
- `backend/` — Python FastAPI REST API (`pypdf`, `google-genai`, `livekit-api`, `supabase-py`) with automatic local SQLite fallback when service keys are unset
- `agent/` — Python LiveKit Agents Voice Worker (`Deepgram Nova-3 STT -> Gemini 2.5 Flash LLM -> Cartesia Sonic-3 TTS` + `@function_tool record_answer_and_adapt` + LiveKit Data Channel `agent_state`)
- `supabase/migrations/001_init.sql` — PostgreSQL schema, RLS policies, auth trigger, and `resumes` Storage bucket

## Quick Start

1. **Copy environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `LIVEKIT_*` credentials (the public Supabase URL & key are already pre-filled in `frontend/.env.local`).

2. **Start FastAPI Backend**:
   ```bash
   cd backend
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```

3. **Start LiveKit Voice Agent Worker** (requires LiveKit Cloud & Gemini keys):
   ```bash
   cd agent
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   python worker.py dev
   ```

4. **Start Next.js Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:3000`.
