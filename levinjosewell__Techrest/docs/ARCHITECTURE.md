# PLAYTRACE — Multi-game Performance Intelligence

PLAYTRACE is a prototype match-analysis platform for PUBG PC, Counter-Strike 2 (CS2), and Fortnite. It turns player-submitted match statistics into game-specific performance metrics and explainable coaching prompts.

## Implemented workflow

1. A player selects PUBG PC, CS2, or Fortnite.
2. The player enters match statistics from the scoreboard or chooses a clearly labelled demo dataset.
3. The Next.js frontend submits the match to FastAPI.
4. FastAPI validates game-specific required fields, calculates derived metrics, and runs deterministic coaching rules.
5. SQLite stores the submitted stats and generated report.
6. The dashboard displays the performance index, metric breakdown, coaching insights, and match history.

## Game-specific inputs

- PUBG PC: kills, deaths, damage, survival minutes, placement; optional headshot rate and revives.
- CS2: kills, deaths, assists, ADR, headshot rate, KAST, rounds played; optional rounds won, utility damage, and flash assists.
- Fortnite: eliminations, deaths, damage, placement, accuracy; optional builds, edits, and materials used.

## API

- `GET /api/v1/health` — service health.
- `POST /api/v1/matches` — validate, analyse, and save one game match.
- `GET /api/v1/matches` — list saved matches.
- `GET /api/v1/matches?game=CS2` — filter match history by game.
- `POST /api/v1/sessions` and `GET /api/v1/sessions` — optional QUICKDRAW practice history.

## Honest prototype boundaries

- There is no direct connection to PUBG, CS2, or Fortnite accounts, live game servers, replay files, or anti-cheat protected telemetry.
- Match statistics are manually entered or supplied by a labelled demo dataset.
- Coaching is a deterministic rules engine, not a trained machine-learning model or an external LLM.
- The performance index is a prototype composite estimate, not an official rating, rank, or validated skill score.
- Insights describe possible patterns from the submitted match. Multiple matches are needed before treating a pattern as consistent.
- SQLite stores data on the machine running the backend.
