# Pivot Plan: LIMBO-style monochrome puzzle-platformer + AI NPCs (PS 9.11)

> Direction change: **no pixel art. Strictly black / grey / white, silhouette world, physics puzzles, monsters + combat,
> health bar (not lives), infinite lives via checkpoints.** The AI-NPC system (the actual PS 9.11 answer) stays.
> This replaces the "pixel RPG" rendering/world plan in `PLAN.md`; the AI, input, menus and voice layers carry over.

## 0. What the references actually tell us

The G2A link is only a list of ten "games like Limbo" (Inside, Feist, Inside My Radio, The Swapper, Never Alone,
Ori, Typoman, Hollow Knight, Another World, Black the Fall, Gris, …). So I derived the style from Limbo/Inside
themselves (Wikipedia, the Game Developer design analysis of Limbo's level design, Playdead's GDC talk on Inside's rendering).
What those sources say, and how we use it:

| Finding | Design rule for us |
|---|---|
| Look = monochrome + **film grain**, soft focus, strong lighting; compared to film noir / German Expressionism | The look is a **render stack**, not "grey sprites" (see §2). |
| The boy's **glowing white eyes** keep him readable when his body melts into darkness | Player + friendly NPCs + companion get white eyes. Nothing else does. |
| **Lighting marks interactivity**: lit/high-contrast objects are usable, background is soft | Interactive props are the sharpest, darkest shapes; background is blurred grey. |
| Teaches **without text**: affordances (handles afford pulling) | Zero tutorial text. Mechanics are introduced safely first, then made dangerous. |
| "Trial and death": fast respawn, deaths teach | Respawn ≤ 1.2 s, dense checkpoints, no loading. |
| Design critique: once a puzzle is solved in your head, repeat deaths are boring; **reflex set-pieces stay challenging** (the spider boss is praised) | Keep puzzle death-traps *forgiving after the solution is known*; put the real tension in reflex chases/fights. |
| Cinematography: camera zooms out to show scale/emptiness | Scripted camera pulls at key beats (cheap, huge mood). |
| Sound is a masterpiece: no music, ambience only | Generated ambience + tension audio; no music track. |
| Companion precedent: *Never Alone* (fox), *Inside*, *Feist* | Our AI companion is a **white moth**, see §6. |

## 1. Tech stack — re-decided on mechanics (not just "latest")

The pixel game's requirements were *tight tile-platformer feel*. The new ones are different, so the stack changes:

| Need | Why the old stack fails | New choice | Reasoning |
|---|---|---|---|
| **Physics puzzles**: push/pull crates, swinging ropes, seesaws, counterweights, pulleys, buoyancy, crushers, rolling logs | My hand-written AABB controller can't do joints or stacking. Phaser's Arcade physics has no joints. | **planck.js** (Box2D port, TypeScript types, deterministic fixed step) | Box2D's *joint set* (revolute, rope, distance, prismatic, pulley, wheel, weld) is exactly the vocabulary of Limbo-style puzzles. Rigid bodies + joints give emergent interactions and ragdolls for free. |
| **The look**: per-layer blur (depth of field), animated grain, vignette, fog, light shafts, bloom on eyes | Phaser forces me into its pipeline; pixel-art settings are wrong | **PixiJS v8** | Pixi's strength is exactly this: **per-container filters** (BlurFilter on background/foreground layers, NoiseFilter for grain, ColorMatrix for grey lock, custom GLSL for vignette/light). Each Limbo layer = one Pixi container with its own filter. |
| Vector silhouettes at any resolution (no sprites) | Pixel textures | **Procedural vector art** (Pixi `Graphics` polygons with noise) | See §2.4: trees, rocks, grass, terrain edges, ropes and machinery are generated — consistent style, zero art pipeline, resolution-independent. |
| Controller / mouse / keyboard, settings, device I/O, AI, voice | — | **Keep my existing modules** (`input.ts`, `settings.ts`, `audio.ts`, `voice.ts`, `ui.ts`, `ai/mind.ts`, `vite/openrouter.mjs`) | They don't depend on Phaser. Only `Game.ts`, entities and `display.ts` are rewritten, so swapping Phaser→Pixi is cheap now and cheaper than fighting Phaser later. |
| Language/tooling | — | TypeScript + Vite (unchanged) | Typed physics/AI schemas, instant reload for tuning puzzles. |

**Honest caveats:** I haven't yet verified Pixi v8's built-in `NoiseFilter` and `BlurFilter` perform as I expect at 1080p
on your RTX 4050 (very likely fine; mitigated by *pre-baking* blurred background layers into textures once). The first 45-minute spike proves: (1) grain+vignette+blur
look right, (2) planck.js rope + crate + player contact feels right. If Pixi's filters disappoint, fallback is a single
custom full-screen WebGL pass; physics choice is independent.

**Not chosen:** Matter.js (weaker joints, less stable stacking), Godot (see PLAN.md: team merge + setup), Phaser 4 (keeps working,
but its renderer/FX are tied to the pixel path I just validated; Pixi gives cleaner per-layer filters).

## 2. Art direction — "strict Limbo"

### 2.1 Palette rule
Only greys. `#000` silhouettes, `#0b0b0b–#1a1a1a` near-black, mid greys for far layers, `#d8d8d8–#fff` sky glow, eyes and light.
A global ColorMatrix **grayscale lock** at the end of the stack guarantees no stray colour anywhere (incl. UI).

### 2.2 Render stack (back → front)
| # | Layer | Treatment |
|---|---|---|
| 1 | Sky | Radial/vertical gradient: bright pale-grey horizon glow → dark top |
| 2 | Far silhouettes (distant trees/hills/ruins) | light grey, **heavy blur** (pre-baked), slow parallax |
| 3 | Mid silhouettes | mid grey, medium blur |
| 4 | Fog bands | white→transparent gradients drifting slowly; thicker near the ground |
| 5 | **Playfield** | pure black, **sharp**: terrain, props, physics objects, the boy, monsters |
| 6 | Light shafts / god rays | additive soft polygons through gaps in canopy |
| 7 | Foreground | black, **blurred**, parallax > 1: grass blades, branches, hanging chains |
| 8 | Post | animated **film grain**, **vignette**, mild bloom on eyes/lights, optional 2.39:1 cinematic bars; grayscale lock |

### 2.3 The avatar
A small silhouette boy, ~1/10 of screen height, with **glowing white eyes**. Built as a **procedural skeleton**
(head, torso, 2 arms, 2 legs; tapered polygons) driven by state (walk/run gait via sine + foot IK, jump, fall, crouch,
grab-push/pull, climb, swing, swim, hurt, swing-weapon). **No sprite sheets.** On death the same parts become a
**ragdoll** (planck bodies + joints) that tumbles, then fades. Non-gory by design (cleaner for a live demo; no dismemberment).

### 2.4 Procedural world kit (the "never from scratch" answer for art)
Seeded generators produce: noisy terrain silhouettes, trees (recursive tapered branching), dead trees, grass blades, rocks, hanging vines,
ruined pillars, fences, crates/barrels, gears, saw blades, signs, chains/ropes (segmented), bridges (planks on joints), lanterns.
The look stays consistent because everything shares one shape language: **hard black polygon edges + slight jaggedness**.

## 3. Mechanics

### 3.1 Movement & interaction (feel carried over from the pixel build)
Walk/run, variable jump, **coyote time + jump buffering** (kept), crouch, **grab** (hold to attach to a crate: pull/push at reduced speed via joint),
**climb** (ropes/ladders/ledges), **swing** (rope/chain momentum), **hang/mantle** ledges, **swim** (buoyancy, stretch goal),
**throw** (rocks/objects, aim with mouse or right stick), **use** (levers, winches).
Controls map through the existing action layer: add `grab` (hold), `throw`, `aim` actions; controller keeps full parity.

### 3.2 Puzzle vocabulary (all physics, taught by affordance)
1. **Push/pull a crate** to reach a ledge → *teaches grab*.
2. **Counterweight**: pull a heavy box onto a seesaw/lever to launch or lower a bridge.
3. **Rope & swing**: swing across a pit; cut/drop rope with a thrown rock.
4. **Trigger chain**: throw a rock to hit a distant switch → drops a log/crusher.
5. **Lure**: make monsters chase you across a trap, then fire the trap (combat as puzzle).
6. **Water + floating crate** (buoyancy) — stretch.
Rules: introduce safely → add risk → combine. Lit interactive objects; no text hints. Companion offers *optional* hints (see §6) without breaking the silence.

### 3.3 Health (replaces lives) and checkpoints
- **Health bar**: a thin pale line, bottom-left, **fades out at full health**, appears on damage. Subtle body language at low health: slower walk, hard breathing, heartbeat audio, tighter vignette.
- **Damage table** (tunable in one file): crawler bite 20 · spider swipe 35 · spikes 40 · falls scale with speed · **lethal**: saws, crushers, deep water (timer) — keeps Limbo-style hazards sharp.
- **Regen only at checkpoints** (a **lantern** that lights when touched, heals fully). Health becomes a resource across a section = tension without lives.
- **Death → instant respawn at last lantern**, health full, ≤ 1.2 s, ragdoll + fade. **Infinite attempts.** Each lantern stores a snapshot (flags, items, doors opened). The segment's physics objects are rebuilt fresh, so puzzles reset cleanly.

### 3.4 Combat & monsters (Limbo-appropriate: weapons are scarce, environment is the weapon)
- **Melee**: pick up a stick/pipe → slow, heavy swing (windup → active sensor sweep → recovery). Knockback + stagger. Short reach by design.
- **Throwables**: rocks stun and **attract** monsters by noise.
- **Environment kills**: lure into traps/crushers (the "clever" kill, highest reward).
- **Monsters (MVP)**: **Shade Crawler** (small, lunges, 2 HP; patrol → hears noise → chase → telegraphed lunge → stagger) and **the Spider** (large set-piece; reflex chase, defeated by luring its leg/body into a crusher).
- Enemy AI = small state machines (patrol / alert / chase / windup / attack / stagger / dead), telegraphs in body pose + audio.
- Stretch: hunter-children with spears (human enemies).

## 4. How PS 9.11 (AI NPCs) fits a nearly wordless world

Limbo has no dialogue; PS 9.11 *requires* free-form conversation. Resolution = **make talking rare, eerie and meaningful**:
- NPCs are **grey figures with white eyes** half-hidden in fog: a **lantern Keeper** (checkpoint guardian), a **lost child**, a **drowned ferryman** (names are placeholders for the story devs).
- Conversation is **whispered**: soft vignette, the world dims, NPC's lines appear as **faint white typewriter subtitles** near their head; the voice uses low-pitch slow whisper TTS.
- Player asks via **suggested thoughts** (short grey phrases), free text, or voice; controller uses chips + hold-to-speak (already built).
- NPCs still have everything judges want: persona, grounded lore, memory, trust, **actions that change the game** (open a gate, light a lantern, give the stick, reveal a hint, follow you).
- Persona rewrite needed: sparse, cryptic, short sentences (prompt already caps length). **Story devs: please keep that tone.**
- The Mind Inspector (F2) stays, restyled in grey.

## 5. Audio (no ElevenLabs, as requested)
Generated in WebAudio: wind bed, distant drones, water drips, material footsteps (dirt/wood/metal), rope creak, monster growl cues,
**heartbeat on low health**, tension swell near enemies. **No music.** NPC voice = browser TTS tuned to whisper (free).
Optional later: drop CC0 ambience files in `public/audio/` if you download any.

## 6. The AI companion (replaces the fox): **the Moth**
A small glowing white moth that follows the boy. It **lights dark areas**, **distracts monsters** (flutters at their face to stagger/redirect — the "attack assist"),
and **talks** with the same Mind engine: remembers you, answers "what now?", gives **graduated hints** (nudge → clearer → explicit) only when asked or after long failure.
Silent by default; chattiness setting kept. Precedent: *Never Alone*'s fox.

## 7. MVP scope — a 5–7 minute vertical slice

| Beat | Content | Proves |
|---|---|---|
| 1. Wake in the forest | fog, light shafts, walk/jump, camera pull-out | art style + feel |
| 2. Crate puzzle | push/pull crate to a ledge | grab + physics |
| 3. Rope swing + gap | swing, drop, hazard | joints |
| 4. First monster | pick up stick; Crawler fight; death → lantern respawn | combat + health + checkpoints |
| 5. **Keeper NPC** at a lantern | AI conversation, gives a hint/item | **PS 9.11** |
| 6. Moth joins | companion + assist + chat | differentiator |
| 7. Trigger chain | throw rock → switch → crusher | lure/trap puzzle |
| 8. Spider chase | reflex set-piece, lured into crusher | tension + payoff |
| 9. Gate/elevator | ending, "to be continued" | complete loop |

**Cut first if time slips:** water/buoyancy, human enemies, second NPC, ragdoll polish, cinematic bars. **Never cut:** the render stack, grab/crate physics, health+lantern loop, Keeper conversation.

## 8. Milestones & exit tests

| # | Work | Exit test |
|---|---|---|
| M0 | **Spike** (≤45 min): Pixi layers+grain+vignette+blur; planck player + crate + rope | Screenshot reads as Limbo; crate pushes believably |
| M1 | Playable core: terrain, player controller on planck, parallax, camera, input, health bar, lantern respawn | Run/jump/grab through beats 1–3 on keyboard **and** pad |
| M2 | Combat + monsters + traps | Beat 4 and 7 playable |
| M3 | Restyle dialogue/menus/settings in monochrome; wire Mind (existing) to Keeper + Moth | Beat 5–6 with cloud AI **and** offline fallback |
| M4 | Spider set-piece, ending, ambience, tension audio | Beats 8–9 |
| M5 | Tuning pass, eval harness for NPC dialogue, README/demo script | Full 5–7 min run, no crash; offline mode proven |

## 9. Reuse vs rewrite

| Keep | Restyle | Rewrite |
|---|---|---|
| `settings.ts`, `input.ts` (+grab/throw/aim), `audio.ts`, `voice.ts`, `ai/mind.ts`, `vite/openrouter.mjs`, `npcs.json` structure | `ui/ui.ts` + `style.css` (monochrome, grain, thin type), menus | `Game.ts`, `entities/*`, `display.ts`, `world.ts` (→ level data for physics world), pixel art code |

## 10. Risks
- **Look doesn't read as Limbo** → M0 spike gate; the render stack is cheap to tune before any content exists.
- **Physics tuning eats time** → one `tuning.ts`; stick to ≤ 6 puzzle types; fixed-step determinism; record/replay input tests.
- **Filter cost at 1080p** → pre-bake blurred layers; render-scale setting.
- **Tone clash (chatty AI in a silent world)** → whisper UX, short lines, rare NPCs.
- **Story/tone from other devs** → they supply NPC cards + level beats in the existing JSON/TS content files.

## 11. Decisions I made (shout if you disagree)
1. Pixi v8 + planck.js, drop Phaser. 2. Non-gory deaths (fade/ragdoll). 3. Health regen only at lanterns.
4. Companion is a **moth**, not a fox. 5. No music; generated ambience only. 6. Title/story = placeholders for the story devs.


---
## Status update (MVP built)
The plan above was executed: Pixi v8 + planck.js, monochrome render stack, health bar + lantern checkpoints, blade/dash combat.
The story devs' script replaced my placeholder beats (moth companion, crate/rope puzzles): the level now follows their Severance
design (Vane / Marrow / Sera / First Discard, the Unmaking, the four obstacle types, four puzzles, three endings).
See `README.md` for the mapping and the deliberate differences (strict B&W vs the doc's red accent, Puzzle 3 not built).
