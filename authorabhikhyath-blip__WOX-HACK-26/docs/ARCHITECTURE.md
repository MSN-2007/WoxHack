# Architecture

The Severance is a browser game. The rule that shapes everything: **the simulation never touches the screen**, and **the AI never touches the simulation directly**. Each layer can be tested, replaced or run without the others.

```
 keyboard · mouse · gamepad                       free LLMs via OpenRouter
          │                                                │
   systems/input.ts                              vite/openrouter.mjs  (server side: holds the key,
   (one Actions struct)                            discovers free models, hedged failover)
          │                                                │
          ▼                                                ▼
 ┌────────────────┐  events   ┌──────────────┐  JSON   ┌─────────────┐
 │ scenes/Game.ts │◄─────────►│ sim/ (pure)  │◄────────│ ai/mind.ts  │  rules brain = fallback AND guard
 │ orchestration  │  step()   │ planck.js    │ actions │ NPC minds   │
 └───────┬────────┘           └──────────────┘         └─────────────┘
         │ state                                              ▲
         ▼                                                    │ text / voice
 ┌────────────────┐        ┌─────────────────┐       ┌────────┴────────┐
 │ view/ (PixiJS) │        │ ui/ (DOM)       │       │ systems/voice   │
 │ layers, shaders│        │ menus, dialogue │       │ Web Speech API  │
 │ skins, FX      │        │ onboarding, HUD │       └─────────────────┘
 └────────────────┘        └─────────────────┘
```

## Layers

| Layer | Files | Responsibility | Depends on |
|---|---|---|---|
| **Simulation** | `src/game/sim/{core,boy,level}.ts` | Physics (planck.js / Box2D), the hero controller, stamina, attacks, hit boxes, enemies, hazards, puzzles, the Unmaking. Pure TypeScript, runs headless in Node | planck only |
| **Level data** | `src/game/levels/*.ts` | Coordinates, hazards, NPC spots, zones. The story devs edit this, not code | types only |
| **AI** | `src/game/ai/mind.ts`, `src/content/*.json`, `vite/openrouter.mjs` | NPC personalities, memory, trust, the JSON contract, rules brain, action gating | none (talks to `/api`) |
| **View** | `src/game/view/*.ts` | Renders the sim state. Parallax layers, godrays, glitch, shockwave, particles, damage numbers, enemy bars, skins | pixi.js, pixi-filters |
| **UI** | `src/game/ui/*.ts`, `src/style.css` | Menus, dialogue ribbon, Brain Inspector, HUD, hints, onboarding | DOM |
| **Systems** | `src/game/systems/*.ts` | Input unification, procedural audio, speech in/out, display layout | browser APIs |
| **Scene** | `src/game/scenes/Game.ts` | The only place that knows about all layers. Fixed 60 Hz loop, event routing, camera, hit-stop, trauma shake | everything |

## The frame loop

1. `Controls.poll()` merges keyboard, mouse and gamepad into one `Actions` object (`x`, `jumpPressed`, `attackPressed`, `heavyPressed`, `sprintHeld`...). Game code never reads raw keys.
2. Edges (jump, attack) are **latched** until the next fixed step, so a tap that lands between two steps is never lost.
3. `Level.step(actions)` advances **exactly 1/60 s** (an accumulator catches up if a frame is slow). Order: hero, Unmaking, gate, shards, bells, wind, bridge, rubble, hourglass, boss, enemies, physics, deaths.
4. The sim pushes `SimEvent`s (`hit`, `slam`, `noStamina`, `hgFlip`...). `Game.handleEvents()` fans them out to audio, view effects, hit-stop, camera trauma and hints.
5. `WorldView.update()` draws the current state. Rendering never changes the simulation, so frame rate cannot change gameplay.

## Combat, stamina and hit boxes (`sim/boy.ts`)

* One pool: `stamina / maxStamina`. `spend(cost)` is the only way to pay. Not enough, or exhausted: the action is refused and a `noStamina` event tells the HUD to flash the bar.
* Regeneration starts `0.55 s` after the last spend, is faster while crouched and faster again under adaptive help.
* Attacks are data: `TUNE.atk[kind] = { windup, active, recover, reach, h, dmg, cost, kb }`. A swing is a timeline. The **hit box exists only during `active`**, and `swingBox()` returns it in world space. Enemies test their own box against it once per swing (`swingHit` set), so a swing cannot hit twice.
* Hurt boxes: hero `0.44 x 1.28 m`, stalker `0.44 x 1.24 m`. Press **F4** in game to draw every box the sim tests.
* Damage events carry `amount` and `crit`, which the view turns into floating numbers.

## The AI contract (`ai/mind.ts`)

Every NPC reply is one JSON object: `{dialogue, emotion, trust_delta, world_action, memory_entry}`. The prompt contains the character card, live **telemetry** (hero HP, distance to the Unmaking, deaths, current puzzle state including the hourglass lane) and the **shared world memory** all NPCs read and write.

Safety nets, in order:
1. The server (`vite/openrouter.mjs`) discovers currently free models, races them hedged across different providers, rejects truncated or invalid JSON and retries once.
2. The client times out at 13 s.
3. The deterministic **rules brain** answers instantly when the cloud fails. It is also a **guard**: a strong event (a caught lie, a threat) cannot be under-reported by a weak model.
4. **Action gating**: a model can only propose `world_action`; the game checks trust (gate 50, bridge 60, boss help 50) before anything happens.

The API key lives only in the server process (`.env`, git-ignored). The browser bundle contains no key.

## Skins (`view/skin.ts`)

The hero can be drawn three ways: procedural silhouette, **parts** riding the animated skeleton, or **frames** (per-state images). Frames are chosen by state: `idle`, `run`, `sprint`, `jump`, `fall`, `crouch`, `hurt`, `dash`, `slash`, `heavy`, `sprintSlash`, `plunge`, each with an optional `_armed` variant. Attack states are driven by the swing timeline, not a clock, so the art lines up with the hit box. `tools/make-skin-from-sheet.py` turns the artist's sprite sheet into the `hero-sheet` skin. Selecting a skin is race-safe (a newer choice wins over a slow load).

## Rendering notes

* World units are metres, y points down. The camera is a soft follow with look-ahead, trauma-based shake (`shake = trauma²`) and hit-stop capped at 14 frames per second.
* Layers (back to front): sky, far, mid (godray filter), fog, world, fog, foreground, hanging, light beams, lightning flash, vignette. Stage-wide grain and a grayscale lock keep strict black and white.
* Particles are capped (260) with a distinct signature per event. Damage numbers are pooled `Text` objects scaled into world space.
* `Settings -> Shader effects` turns off godrays, glitch, shockwave, zoom blur and the lightning flash. `Render scale` lowers internal resolution.

## Tests

| Command | What it proves |
|---|---|
| `npm run validate` | story JSON, NPC cards, skin folders (files exist, PNG, sizes) |
| `npm run test:sim` | a scripted bot plays the **whole level** headless, including the Hourglass solver, to the Arbiter; plus 16 checks on stamina, attack types, reach, plunge, sprint lunge and the hourglass |
| `npm run test:npc` | 15 NPC behaviour checks (lie caught, threat, prompt injection, gating) |
| `node tools/features.cjs` | browser checks: echoes, journal, whispers, adaptive help, slow-mo, skins, filters |
| `node tools/e2e.cjs` | real browser, real cloud AI, from title to an ending |
| `node tools/capture-v3.cjs` | screenshots of onboarding, combat, hit boxes and the hourglass |

## Folder map

```
src/game/sim      pure simulation      src/game/view    Pixi rendering
src/game/levels   level data           src/game/ui      DOM UI + onboarding
src/game/ai       NPC minds            src/game/systems input, audio, voice
src/content       npcs.json, story.json   public/skins  drop-in art
vite/             dev/prod config + OpenRouter proxy + skin index
tools/            tests, capture, sync-main, sprite-sheet slicer
docs/             this documentation, pitch deck, screenshots
```
