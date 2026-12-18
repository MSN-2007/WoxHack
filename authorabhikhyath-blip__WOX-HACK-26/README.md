# THE SEVERANCE — FORWARD ONLY
**WoxHack · Problem Statement 9.11 "Beyond Scripted NPCs"**

A Limbo-style monochrome puzzle-platformer. The story is by the team's story devs (`docs/` + the script they wrote);
this repo is the engine and the AI NPC system. Every soul in the Afterworld is a **mind**: persona + secret + live game telemetry +
**shared world memory** → a structured JSON decision that changes the game (open a gate, drop a bridge, join the boss fight).

## Run it (Windows/macOS/Linux, Node 20+, Chrome or Edge)
```bash
npm install
cp .env.example .env        # add OPENROUTER_API_KEY (free key at openrouter.ai/keys)
npm run dev                 # http://localhost:8080
```
No key, no internet? It still works: NPCs fall back to a deterministic rules brain automatically.
Optional: `npm run build && npm run preview` serves the optimised build with the same AI proxy.

## Controls
| | Keyboard / mouse | Controller |
|---|---|---|
| Move | A D / arrows | Left stick / D-pad |
| Jump (hold = higher) | Space, W | A |
| **Light attack** (1 damage, fast) | J, or left click | X |
| **Heavy attack** (2 damage, longer reach, slow wind-up) | L, or right click | RB |
| **Sprint** (uses stamina) | hold Ctrl | hold RT |
| **Sprint lunge** | attack while sprinting | same |
| **Plunge slam** | in the air: S + attack | stick down + X |
| Dash (brief invulnerability, uses stamina) | Shift | B / LT |
| Crouch (anchor in Erasure Winds, faster stamina regen) | S | stick down |
| Speak / touch mask / **hold** lever | E (hold) | Y (hold) |
| Pause · NPC Brain Inspector · hit boxes | Esc · F2 · F4 | Start · Back |
Attacks, sprint and dash share **one stamina pool**. See `docs/FEATURES.md`.
In conversation: type anything, pick a thought, or speak (🎤 / X). Esc / B leaves. Home screen → Settings has resolution, render quality, grain, audio output & input device, brain mode.

## Documentation
`docs/ARCHITECTURE.md` (how it is built) · `docs/FEATURES.md` (every mechanic and number) · `docs/pitch/` (the short visual judges deck, plus a `_detailed` version; .pptx and .pdf) · `docs/SKINS.md` (drop-in art) · `docs/WORKFLOW.md` (two-dev branch flow)

## Progress showcase
Screenshots of every key moment plus animated clips: **[docs/PROGRESS.md](docs/PROGRESS.md)**. Regenerate them any time with the game running:
```bash
npm run dev          # terminal 1
npm run capture      # terminal 2: stills + GIFs into docs/  (needs Chrome and ffmpeg on PATH)
npm run e2e          # full browser playthrough with the real AI
npm run features     # Echoes, journal, whispers, assist, slow-mo, skins
npm run capture:extras  # screenshots of the engagement features
```

## For the team: plugging in story and art (no code changes)
| Who | Do this | Docs |
|---|---|---|
| **Character artist** | Drop a folder in `public/skins/<style>/` (parts, frames or NPC images). It shows in *Settings → Character style*; **F3** cycles styles live | [docs/SKINS.md](docs/SKINS.md) |
| **Storyteller** | Edit `src/content/story.json` (prologue, endings, death whispers, Echoes) and `src/content/npcs.json` (NPC minds) | [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) |
| **Sound** | Put CC0 files in `public/audio/` + list in `manifest.json` | [docs/RESOURCES.md](docs/RESOURCES.md) |
| **Everyone** | `npm run validate` checks all of the above before you merge | |

## Player psychology
Self-determination (competence, autonomy, relatedness), flow, goal-gradient, peak-end and failure reframing are built in: adaptive help after repeated deaths, a journey bar, hidden **Echoes** + an *Echoes & memories* journal (`Tab`), supportive death whispers, near-death slow-motion, NPC memory callbacks. Rationale, code locations and sources: [docs/PSYCHOLOGY.md](docs/PSYCHOLOGY.md).

## How the game teaches itself
No tutorial screens. A first-run **How to Play** card (keyboard + controller layout + the three core rules; reopen with **H**), then
contextual hints appear one at a time at the moment of need, with keycaps matching your device, and vanish once you do the thing:
move → jump (a wall you must clear) → crumbling shards → blade → slash → dash (before the bells) → crouch (in the wind) → speak → hold the lever.
HUD: life bar (bottom-left, hidden when full), the Unmaking meter (bottom-right), zone title cards (top).

## What is in the MVP (mapped to the story doc)
| Doc | Implemented |
|---|---|
| Prologue, title card, forward-only premise | Skippable typed cinematic over rising lanterns |
| **The Unmaking** (static wall, standing still speeds it up, dialogue never fully pauses it) | Creeping wall with per-zone speed; idle penalty; slowed (never frozen until it is close) during chats |
| **Memory Shards**, **Pendulum Bells**, **Erasure Winds**, **Hollowed Stalkers** | All four: crumbling slabs, chiming bells (dash through), gusts (crouch to anchor), sprinting stalkers (parry/slash) |
| Blade, dash, **health bar** (not lives), **infinite lives via lantern checkpoints** | Yes; health fades out when full; heals at lanterns; instant respawn |
| **Puzzle 1 · Mirror of Borrowed Words** (Vane) | Free-text conversation; catch his lie about the Festival (every 3 years, midnight); he then `OPEN_GATE`s and names the true mask. Touch a wrong mask and the static surges |
| **Puzzle 2 · The Weight of Trust** (Marrow) | Live trust score; ≥60 he holds his lever (`DROP_BRIDGE`), you hold yours (hold E); threaten him (<30) and he cuts the rope: the bridge collapses and an emergency shard-parkour route appears |
| Sera (the Forgotten Scholar) | Conversation + lore; trust ≥50 → `JOIN_BOSS_FIGHT` |
| **The First Discard** + shared memory | Opens by quoting what you actually did; shockwave rush; allies change the fight (Vane shatters its shield, Marrow slows the static, Sera slows the waves) |
| **Puzzle 3 · The Inverted Hourglass** (Sera's trial) | Two lanes (ground and raised blocks). One lane grows spikes; the next lane flickers, then they swap. Stand where the spikes are not. Non-lethal damage, so it teaches instead of punishing |
| **Puzzle 4 · Lock of the Clean Slate** | The Arbiter asks *"Why do you refuse to be erased?"* and weighs your answer against trust, threats, deaths, hesitation → **Ending A / B / C** |
| **AI blueprint**: JSON `{dialogue, emotion, trust_delta, world_action, memory_entry}`, telemetry, shared memory, Brain Inspector | Yes (see below) |

### Deliberate differences from the doc
- **Art:** the doc says 16-bit pixel art with red accents; we were directed to **strict black-and-white, non-pixelated Limbo style**. A *Red accent* toggle in Settings restores red for the ribbon, danger and the Seal.
- **Puzzle 3 (Inverted Hourglass)** is not built (the doc's own 8-hour plan lists Vane, Marrow and the boss as the MVP). Sera is playable as an NPC.
- While a conversation is open, enemies hold and rubble pauses (the static keeps creeping), so chatting is tense but not unfair.

## AI architecture (`src/game/ai/mind.ts`, `vite/openrouter.mjs`)
```
player words ─► context: persona + secret + retrieved lore + LIVE TELEMETRY (hp, distance_to_static_wall, deaths, puzzle state)
                         + SHARED WORLD MEMORY (what the player promised/threatened to every NPC)
             ─► cloud: local proxy (key stays server-side) → hedged request across DIFFERENT free OpenRouter models
                       (auto-discovered; rejects truncated/invalid JSON and fails over)
             ─► rules guard: strong puzzle events (caught lie, threat, honest promise) can't be under-reported by a weak model
             ─► validator: clamp trust_delta, gate world_action on trust, allow-list per NPC
             ─► commit: trust meter, shared memory, **world_action → game state**
   any failure ─► deterministic offline brain (same contract), so the demo never dies
```
Press **F2** for the NPC Brain Inspector: live telemetry fed to the prompt, trust meter, emotion, world_action, `memory_entry`, shared-memory log, retrieved lore, raw model output, provider/model/latency.

## Tests (judging asks for "testing with realistic scenarios")
```bash
npm test            # headless physics playthrough + NPC eval harness
```
- `tests/sim.test.ts`: a bot plays the whole level in the simulation (shards, stalkers, gate action, bells, wind, Marrow bridge, boss, Arbiter).
- `tests/npc-eval.test.ts`: 15 probes: understanding, trust dynamics, grounding, prompt-injection resistance, action gating, shared-memory recall, endings.

## Where the team edits
- `src/content/npcs.json`: personas, secrets, lore, opening lines, chips, allowed actions, voices.
- `src/game/levels/severance.ts`: zones, obstacle placement, NPC spots, checkpoints.
- `src/game/sim/core.ts`: feel and damage tuning (`TUNE`).
- `src/game/view/*`: the Limbo render stack (layered blurred silhouettes, fog, beams, grain, vignette, grayscale lock).

## Tech
PixiJS v8 (render + per-layer filters) · pixi-filters (godray, glitch, shockwave, zoom blur) · planck.js (Box2D) physics · TypeScript · Vite · WebAudio-synthesised sound (no assets, no music) ·
Web Speech API (NPC voices + voice input) · OpenRouter free models.
