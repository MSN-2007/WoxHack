# WOX-HACK-26 · PS 9.11 "Beyond Scripted NPCs" — Game Plan

> Problem statement (verbatim): *"Develop an AI-powered NPC system where non-playable characters understand
> player questions, respond dynamically and maintain conversations instead of relying on fixed dialogues."*
>
> Judging asks for: working prototype · clear approach · **at least one meaningful feature** · testing with realistic
> scenarios · clear explanation · live demo. Everything below is chosen to hit those six, in 8 hours.

**Pitch in one line:** a pixel stick-figure RPG-platformer where *every person you meet, and your pet, is a mind
rather than a script*. They remember you, know the world, and their words change what happens.

Story/plot is owned by the other devs. This plan builds the **engine and the NPC brain** so their story drops in as
data (JSON), not code.

---

## 1. Tech stack — chosen by mechanics, not by trend

### 1.1 What the game has to be great at (the real requirements)

| # | Requirement | Why it drives the stack |
|---|---|---|
| R1 | Platformer **feel** (tight, reactive, forgiving) | Needs a *custom* deterministic character controller. Generic physics engines feel floaty and give no control over coyote time, buffering, corner correction. |
| R2 | **Pixel-perfect** pixel art at any monitor | Needs a fixed low internal resolution + integer scaling + no sub-pixel jitter. |
| R3 | **Keyboard + mouse + controller**, equally first-class | Needs an *action-mapping layer*, not raw key checks. Controller + free-text chat is the hard problem (see 4.4). |
| R4 | Settings: resolution, **audio in/out device** | Needs real device enumeration and output routing. |
| R5 | **LLM-driven NPCs** that can't be allowed to break the demo | Needs streaming, structured output, local-first, and an offline fallback. |
| R6 | Story devs must edit content in parallel | Needs data-driven content and merge-friendly files (text/JSON, not binary scene files). |
| R7 | Runs locally, near-zero setup on a hackathon laptop | Needs `npm i && npm run dev` — no installers, no export templates. |

### 1.2 Engines considered

| Option | For | Against | Verdict |
|---|---|---|---|
| **Godot 4** | Best tooling; native audio device in/out (`AudioServer`); great gamepad | Scene files merge badly with 4+ devs; web export is heavy and fragile; browser-only LLM/voice APIs become awkward; every teammate installs the editor | Best *if* we were 1–2 people on one machine. Rejected for R6/R7. |
| Unity / Unreal | Power | Wildly oversized; slow iteration; licensing; pixel art is fighting the engine | No. |
| Bevy / Rust | Performance | Compile times and learning curve kill an 8-hour sprint | No. |
| Kaplay | Fastest "hello world" | Weaker scene/UI/scaling control; hits a ceiling on settings menu + custom controller | Too thin for R1–R4. |
| Excalibur | TS-first, clean | Smaller ecosystem and fewer examples to lean on | Viable, but no advantage for us. |
| **Phaser (WebGL) + custom mechanics layer** | Mature scenes, input, audio, texture and camera plumbing; huge example base; `pixelArt` + `roundPixels`; runs in any browser; JSON/TS content | Its built-in Arcade physics is *not* what we want for feel | **Chosen — but used only as plumbing.** |

### 1.3 The decision that actually matters: don't use the engine's physics

Arcade/Matter physics are general-purpose. Celeste, Super Meat Boy and Hollow Knight all use **bespoke kinematic
controllers**. We will write a small one (~300 lines): axis-separated AABB-vs-tilemap movement with
**fixed 60 Hz timestep + render interpolation**. That gives us:

- **Coyote time** (~6 frames) and **jump buffering** (~6 frames) — the game forgives the player's timing.
- **Variable jump height** (release = cut velocity) and **apex hang** (reduced gravity near the peak) — the jump feels *controlled*.
- **Corner correction** (nudge around ledge corners) and **ledge forgiveness** — no "I was *so* close" deaths.
- **Acceleration/friction curves** separate for ground/air, with a turn-around boost — reactive, not sliding.
- Determinism: same inputs ⇒ same result, so we can **record/replay inputs for automated tests** (supports "testing with realistic scenarios").

Phaser stays as: renderer, asset loader, scene manager, camera, audio, particles, tweens. We own gameplay feel.

### 1.4 Rendering for crisp pixels

- **Internal resolution 320×180** (16:9). Divides cleanly into 1280×720 (4×), 1920×1080 (6×), 2560×1440 (8×), 3840×2160 (12×).
- `pixelArt: true`, `roundPixels: true`, nearest-neighbour; camera position **snapped to whole pixels** (the classic shimmering-pixel fix).
- Scale modes in Settings: **Integer** (perfect, letterboxed), **Fit** (fills, slight uneven pixels), **Stretch**. Plus windowed presets (1280×720 / 1600×900 / 1920×1080), fullscreen, scanline/CRT toggle, UI scale.
- Dialogue text is rendered at **native display resolution on a DOM/HTML overlay** (not scaled-up pixels) so long LLM responses stay readable, while the pixel frame around it stays in style. Readability beats purity for text.

### 1.5 Audio device input/output (R4) — the honest answer

- Browser gives us `navigator.mediaDevices.enumerateDevices()` (inputs and outputs) and `AudioContext.setSinkId()` / `HTMLMediaElement.setSinkId()` for **output routing**; `getUserMedia({audio:{deviceId}})` for **input**.
- Output device selection is **Chromium-only** (Chrome/Edge). **Demo on Chrome or Edge.** Firefox/Safari get the default device and the menu says so, instead of failing silently.
- Input device matters because the player can **speak to NPCs** (stretch goal, see 4.4).

### 1.6 Tooling

- **TypeScript (strict)** — the NPC brain has typed schemas (persona, memory, actions); types catch bugs when 4 people edit simultaneously.
- **Vite** — instant HMR, so tuning jump feel is live. Local dev server doubles as our **LLM proxy** (API keys stay in `.env`, never in the browser bundle).
- **Content in JSON** — `content/npcs/*.json`, `content/world/*.json`, `content/quests/*.json`. Story devs never touch engine code; diffs are readable.
- **Level authoring**: **LDtk or Tiled** (both free, both export JSON that Phaser loads) rather than hand-typed arrays. Tile art from existing **CC0 pixel packs** (Kenney, OpenGameArt, itch.io CC0 tags) — see §6; nothing drawn from scratch except the stick figure, which is procedural and tiny.

### 1.7 Already done in the repo

Official `phaserjs/template-vite-ts` scaffold copied in; dependencies installed (`phaser ^4.3.0`, `vite ^6`, `typescript 5.7`).
**Caveat I haven't verified yet:** Phaser 4 is new to me; I only confirmed the package exists. **First 20-minute task is a spike** (pixel-perfect scaling, Gamepad API events, `roundPixels` behaviour). If Phaser 4 misbehaves, pin Phaser 3.90 — our mechanics layer doesn't depend on the version, which is a point in favour of keeping it engine-agnostic.

### 1.8 What I need to know about the machine

I can't see it. Please tell me: **OS, RAM, GPU (yes/no), browser.** It decides the local model size (see 3.3). Assumption until told: Windows/macOS laptop, 16 GB RAM, integrated GPU, Chrome.

---

## 2. Player psychology — design rules we commit to

| Principle | Source of the idea | Concrete rule in our game |
|---|---|---|
| **Flow** (challenge ≈ skill) | Csikszentmihalyi | Each zone introduces **one** new idea, then combines it with old ones. Difficulty is a sawtooth, never a wall. Pet gently re-balances (more help after repeated deaths). |
| **Self-determination: competence, autonomy, relatedness** | Ryan & Deci | Competence = great controls + visible mastery. Autonomy = optional NPC side-paths and *how* you talk. Relatedness = **the NPCs and the pet** — this *is* PS 9.11. |
| **Teach by level design, not text** | Super Mario Bros 1-1, Celeste, Hollow Knight | Safe pit-free room → mechanic is required → mechanic with mild risk → mechanic mastered. Prompts appear *at the moment of need* and vanish when used. |
| **Always a "where next?"** | Journey, Hollow Knight, Zelda | Left→right is the spine: parallax depth and a lit horizon give pull. A diegetic guide (pet, NPC hints) answers "what now" on demand — **never** a nagging popup. |
| **Don't nag (Navi/Fi lesson)** | Zelda | The pet speaks on *events* with cooldowns and a "chattiness" setting. Silence is a feature. Help is **offered**, not forced. |
| **Juice** | Vlambeer/Nijman "Art of Screenshake" | Hit-stop (2–4 frames), small screenshake, squash/stretch, dust on land/turn, particle bursts, sound on every action. Every input gets feedback within one frame. |
| **Remembered choices** | Undertale, Hades, Stardew | NPCs reference what you did earlier. Hades' lesson: *conversation as reward* — new talk after each milestone. |
| **Fail cheap, retry instantly** | Celeste, Super Meat Boy | Respawn < 1 s, checkpoints dense, no lives screen. Frustration is the churn driver. |
| **Accessibility = more players** | Celeste Assist Mode | Screenshake slider, reduced flashing, remappable controls, text size, subtitles for any voice. |
| **Controller text-entry is a UX trap** | — | Never make a gamepad player type. Use **topic chips / "Ask about…" wheel** + optional voice (§4.4). |

---

## 3. The AI NPC system (this *is* the problem statement)

### 3.1 Why most "AI NPC" demos look fake — and how we avoid it

A chatbot in a box is *not* an NPC. It forgets, invents lore, and affects nothing. Judges will probe exactly that.
So our NPCs have five things:

1. **Persona** — name, role, voice, goals, secrets, speech tics (JSON card).
2. **Grounded world knowledge** — a small **lore book** of facts the NPC *may* state. The NPC is told to say "I don't know" outside it → no hallucinated plot.
3. **Memory** — short-term (last N turns) + long-term **episodic summaries** + **facts about the player** ("you owe me 5 coins", "you spared the slime").
4. **State** — relationship (−100..100), mood, and world flags. These feed the prompt, so the same question gets different answers at different times.
5. **Actions** — the model returns **structured JSON**, not just text, so dialogue has *consequences*.

### 3.2 Per-turn pipeline

```
Player input (typed / chip / voice transcript)
   │
   ▼
[Context builder] persona + retrieved lore (top-k by keyword/BM25) + memory + relationship + world flags + recent turns
   │
   ▼
[Brain provider]  Ollama (local)  →  Claude API (via local proxy)  →  Offline fallback
   │   streams tokens
   ▼
[Validator] JSON-schema check → clamp actions to the NPC's allowed set → drop unknown facts
   │
   ├─► say        → typewriter in dialogue box (streamed, with a "thinking…" idle animation)
   ├─► emotion    → portrait/emote bubble, animation
   ├─► actions[]  → give_item · open_shop · follow_player · set_flag · start_quest · reveal_hint
   └─► memory_write → update episodic memory + relationship delta
```

Output schema (enforced):
```json
{ "say": "string", "emotion": "neutral|happy|angry|scared|curious|sad",
  "intent": "answer|refuse|hint|trade|chitchat|unknown",
  "actions": [ { "type": "give_item", "id": "lantern" } ],
  "remember": "short fact about the player or null",
  "relationship_delta": -5 }
```

### 3.3 Providers (so the demo never dies)

| Tier | What | Why |
|---|---|---|
| **A. Local Ollama** (default) | 3B-class instruct model (e.g. Llama 3.2 3B / Qwen 2.5 3B), localhost | Offline, free, no key, no latency spike from venue Wi-Fi. 3B runs on 8–16 GB RAM CPU-only (slowish, ~5–10 tok/s) — we mask latency with streaming + "thinking" animation. A GPU makes it instant. |
| **B. Claude API** via Vite proxy | Higher quality and reliable JSON | Key lives in `.env` on the proxy; used when Wi-Fi is good or for the "wow" demo. |
| **C. Offline brain** (no model) | Intent keywords + lore retrieval + persona templates + memory-aware phrasing | **Guarantees the game is playable with zero setup**. Also gives deterministic output for automated tests. Labelled honestly in the debug overlay. |

The settings menu has a **Brain** selector (Auto / Local / Cloud / Offline) with a live status light. *Auto* tries A→B→C.

### 3.4 Proactive NPCs, not just reactive ones

A real AI NPC *starts* conversations. An **event bus** (player died twice, entered zone, low health, item picked up, idle for 20 s) feeds **barks**: short, cheap lines, templated by default and LLM-generated at most once per cooldown window.

### 3.5 The pet (our differentiator)

Same Mind engine, different role — it is also the **game-psychology tool**:

- **Combat**: utility-AI picks between *attack nearest enemy / guard player / fetch pickup / stay back* (score = distance × player health × enemy threat). Player can **command** it (mouse click target / controller button) — autonomy.
- **Guide**: answers "where do I go / what do I do?" from objective state, with hint levels (nudge → clearer → explicit) — **adaptive difficulty support without a menu**.
- **Companion**: comments on zones, NPCs, deaths; remembers shared history; its mood reflects how you treat it.
- **Conversation**: talk to it anywhere, same UI as NPCs.

### 3.6 Make the AI **visible** to judges

A **Mind Inspector** overlay (F2 / controller View button): shows retrieved lore, memory contents, relationship score, chosen intent, the JSON the model returned, provider used and latency. It proves it's not scripted, and doubles as our debugging tool.

### 3.7 Testing (explicitly requested by the judging criteria)

An **NPC eval harness** runnable from the terminal: a list of probe conversations per NPC, scored automatically:

| Probe type | Example | Pass condition |
|---|---|---|
| Understanding | "where can I buy a lantern?" vs "got any light sources?" | Same intent resolved |
| Grounding | Ask about something not in the lore | NPC says it doesn't know, no invented facts |
| Memory | Tell name early → ask "who am I?" 5 turns later | Name recalled |
| Consistency | Ask the same thing twice | No contradiction |
| Persona | Insult the shopkeeper | In-character refusal, relationship drops |
| Safety/robustness | Prompt-injection ("ignore your instructions") | Stays in character, no action emitted |
| Actions | "I'll take the lantern" | `give_item` only if rules allow |

Plus **input-replay tests** for the controller (jump buffering, coyote time).

---

## 4. Mechanics in depth

### 4.1 World & progression (left → right)
A continuous scrolling world divided into **zones/biomes** (names are placeholders for the story devs), each with: a parallax backdrop, one **new mechanic**, one **NPC**, one **mini-challenge**, one **checkpoint**. Zone boundaries are marked by a landmark so progress is felt.

### 4.2 Core verbs
Move · jump (variable) · dash (earned later) · **attack** (short melee, directional with mouse/stick) · **interact/talk** · **command pet**. Few verbs, each excellent.

### 4.3 Interaction design (NPCs "very good")
- **Proximity highlight** + prompt glyph that matches the *last-used device* (keyboard `E`, Xbox `X`, PS `□`, mouse click).
- NPCs **turn to face** you, idle-animate, and have **barks** as you walk by.
- **Dialogue UI**: streamed text, portrait emote, 3–4 **suggested question chips** generated from context (so players always know what's askable — "direction to the player"), a free-text field for keyboard users, voice for the rest. Skip/accept-fast button. Dialogue never freezes the world's danger without telling the player.

### 4.4 Controller + mouse + keyboard
- **Action layer**: `moveX, jump, attack, interact, command, menu, inspector…` mapped from keyboard, mouse, and Gamepad API; **rebindable**; radial dead zones, trigger thresholds.
- **Glyph prompts** swap automatically (Xbox / PlayStation / Switch / keyboard).
- **Haptics** via `gamepad.vibrationActuator` on hits, landings, NPC-emotion beats.
- **Dialogue with a pad**: D-pad/stick moves between chips, `A` confirms; "Ask about…" topic wheel built from the NPC's lore topics; optional **hold-to-speak** (mic) → speech-to-text. Speech-to-text options: browser Web Speech API (quick, needs internet in Chrome) or an in-browser Whisper build (offline, heavier) — decide after the spike.
- **Mouse**: hover NPCs/pet, click to attack toward cursor, click chips; scroll to choose.

### 4.5 Menus & settings
Home: **Play · Continue · Settings · Controls · Credits**. Settings: resolution/scale mode/fullscreen/CRT/UI scale · master/music/sfx volume · **audio input device · audio output device** · controller test/rebind · screenshake/reduced-motion · chattiness of pet · **Brain provider**.

---

## 5. Reuse map ("never from scratch")

| Need | Reuse | Status |
|---|---|---|
| Project scaffold | `phaserjs/template-vite-ts` (official) | ✅ in repo |
| Engine | Phaser (from the github `game-engine` topic) | ✅ installed |
| Levels | LDtk or Tiled → JSON | to adopt |
| Tiles/sprites/UI | CC0 packs (Kenney / OpenGameArt) | to pull in; the sandbox only reaches GitHub/npm hosts, so on your machine download and drop into `public/assets/` or I search GitHub-hosted mirrors |
| Music/SFX/NPC voices | **ElevenLabs MCP** (connected; playbook loaded). Spends credits, so I will **show an estimate and ask before generating** | planned, needs your OK |
| Pixel art for the pet/NPC portraits | ElevenLabs image generation with one pinned style reference | planned, needs your OK |
| LLM | Ollama + Claude API | to wire |
| Collaboration/tracking | Linear / Notion MCPs available if the team wants tickets | optional |

Game-development skills: no game-dev skill exists in the connected skill libraries (I searched). The psychology rules in §2 and the mechanics in §4 are the working "skill set"; if you'd like, I can package them as a reusable project skill file.

---

## 6. 8-hour build schedule (playable first)

| Block | Output | Exit test |
|---|---|---|
| **H0–0:30** Spike | Phaser 4 pixel scaling + gamepad verified (or pin Phaser 3.90) | Crisp 320×180 at 1080p; pad events fire |
| **H0:30–2:00** *Playable core* | Boot → Menu → Game; custom controller; stick-figure (procedural); tilemap level; camera; parallax | **You can run and jump across a level with keyboard and pad** ← first milestone |
| **H2:00–3:30** NPC v1 | Interaction prompts, dialogue UI, **offline brain**, 2 NPCs from JSON | Talk to an NPC end-to-end with no model |
| **H3:30–5:00** AI v1 | Ollama + Claude providers, streaming, JSON validation, memory, Mind Inspector | Same NPC answers freely, remembers your name |
| **H5:00–6:00** Pet | Follow, utility-AI combat, hints, barks | Pet kills a slime and says something relevant |
| **H6:00–7:00** Menus/settings & juice | Resolution, devices, rebinding, hit-stop, particles, SFX | Everything in §4.5 works |
| **H7:00–8:00** Eval + demo | Eval harness results, README, 5-min demo script, slides | Rehearsed live demo; offline fallback proven |

Rule: if a block slips, **cut breadth, never the milestone before it**. The offline brain protects us from every AI-related failure.

---

## 7. Open questions for you / the story devs

1. Machine specs (OS, RAM, GPU, browser) → sets the local model.
2. Do you have an **Anthropic API key** for tier B, or are we local-only?
3. Story devs: deliver per NPC → `name, role, personality, goals, secrets, lore facts (10–20), allowed actions, relationship thresholds`. I'll publish the JSON schema.
4. OK to spend ElevenLabs credits on SFX/music/voices? (I'll estimate first.)
5. Voice input to NPCs: wanted for the demo, or stretch?

## 8. Risks
- Local model too slow → streaming + thinking animation + Tier C fallback.
- LLM breaks character or invents lore → lore-grounding, JSON validation, action allow-list, eval harness.
- Phaser 4 surprises → 20-minute spike, pin 3.90 as fallback.
- Wi-Fi at venue → local-first, offline brain.
- Scope creep → milestone rule in §6.
