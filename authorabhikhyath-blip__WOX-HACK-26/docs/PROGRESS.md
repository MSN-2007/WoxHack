# THE SEVERANCE — Progress showcase

Captured automatically from the running game (`npm run capture`). Everything below is real gameplay, not mock-ups.
Animated clips are stepped frame-by-frame at 60 Hz so they show exactly what the simulation does.

## 1. Animation polish (animated)
| | |
|---|---|
| ![run, jump, land](media/anim_run_jump_land.gif) | **Run → anticipation → jump → hurdle → landing.** Spring-smoothed pose blending, squash & stretch on take-off/landing, dust puffs, rising-vs-falling limb poses. |
| ![blade slash](media/anim_blade_slash_hitstop.gif) | **Blade combat.** The Hollowed Stalker crouches before lunging (a readable wind-up), the hero's slash draws a bright crescent that outlives the recovery, sparks burst on contact, and 3 frames of hit-stop sell the impact. |
| ![dash through bells](media/anim_dash_through_bells.gif) | **Dash (brief invulnerability).** Afterimages and speed streaks; the pendulum bells swing on a chain with a crown, flared lip and clapper. |

## 2. Teaching the player (no tutorial screens)
Controls are taught at the moment they are needed, as a two-word label with keycaps that match the device (keyboard vs controller):
**teach → test → combine**. Move → a low wall teaches *Jump* → crumbling shards test it → the blade is found → stalkers teach *Slash* → bells teach *Dash* → wind teaches *Crouch* → NPCs teach *Speak* → the bridge teaches *Hold*.

| | |
|---|---|
| ![how to play](screenshots/04_how_to_play.jpg) | First-run **How to Play** (keyboard cluster, controller map, 3 core rules). Reopen any time with **H**, or from Pause. |
| ![wake](screenshots/05_wake_up.jpg) | The hero **wakes up** (crouch → stand) while the camera pulls out from a close-up. |
| ![move hint](screenshots/06_hint_move.jpg) | **Move** hint appears only if you haven't moved, then never returns. |
| ![jump hint](screenshots/07_hint_jump_teach_the_low_wall.jpg) | **Jump** is taught by a wall you must clear (hold = higher). |
| ![shards](screenshots/08_shards_crumble_do_not_stop.jpg) | **Memory Shards** test the jump; the label says only *"Do not stop. The ground remembers."* |
| ![blade](screenshots/09_blade_found_hint.jpg) | The **blade** is earned after the crossing, with its hint and a light ring. |
| ![slash](screenshots/10_blade_slash_sparks.jpg) | **Slash** vs a Stalker: crescent + sparks. |
| ![dash hint](screenshots/16_hint_dash_bells.jpg) | **Dash** introduced right before the bells (zone card now sits clear of the hints). |
| ![wind](screenshots/17_erasure_wind_crouch_to_anchor.jpg) | **Erasure Winds**: crouch to anchor. Wind streaks and the Unmaking meter (bottom-right) appear. |

## 3. The AI NPC moments (PS 9.11)
| | |
|---|---|
| ![vane](screenshots/11_vane_waiting_by_the_mirror_gate.jpg) | **Vane** at the Mirror Gate: three blank masks, only he knows the true one. |
| ![vane talk](screenshots/12_vane_opening_unscripted_conversation.jpg) | Unscripted conversation: type, pick a thought, or speak. Trust meter live. |
| ![vane caught](screenshots/13_vane_caught_in_his_lie.jpg) | Catch his lie about the Festival and he flips to cooperative. |
| ![inspector](screenshots/14_npc_brain_inspector_live.jpg) | **NPC Brain Inspector (F2):** telemetry fed to the prompt, trust, emotion, `world_action`, shared memory, retrieved lore, raw model output and latency. |
| ![gate](screenshots/15_mirror_gate_opens.jpg) | The AI's `OPEN_GATE` action physically opens the gate. |
| ![marrow](screenshots/18_marrow_paranoid_on_the_far_ledge.jpg) | **Marrow**, paranoid, shouting across the chasm. |
| ![marrow trust](screenshots/19_marrow_trust_rises.jpg) | Honesty, a promise and a gift raise his trust past 60. |
| ![lever](screenshots/20_hold_the_lever_together.jpg) | Both must **hold their levers at the same moment**. |
| ![bridge](screenshots/21_bridge_extends.jpg) | The bridge extends. (Threaten him and he cuts the rope instead.) |
| ![sera](screenshots/22_sera_the_blindfolded_scholar.jpg) | **Sera**, blindfolded, tracing runes. |
| ![discard](screenshots/23_first_discard_quotes_your_choices.jpg) | **The First Discard** opens by quoting what *you* did to Vane, Marrow and Sera. |
| ![boss](screenshots/24_boss_shockwaves_and_seal.jpg) | Final fight: erasure shockwaves, the Seal and its shield. Allies you earned change the fight. |
| ![arbiter](screenshots/25_the_arbiter_asks_why_do_you_refuse_to_be_erased.jpg) | **The Arbiter** weighs your answer against your whole run. |
| ![ending](screenshots/26_ending_chosen_by_your_run.jpg) | One of three **endings**, with the trust stats behind it. |

## 4. Structure, feedback and settings
| | |
|---|---|
| ![death](screenshots/27_the_static_takes_you_death.jpg) | Death: the Unmaking consumes the hero; ash and a ragdoll. |
| ![respawn](screenshots/28_respawn_at_the_lantern.jpg) | Instant respawn at the lantern. Infinite lives, health restored. |
| ![pause](screenshots/29_pause_menu.jpg) | Pause. |
| ![settings](screenshots/30_settings_resolution_audio_devices_brain.jpg) | Settings: window size, render quality, grain, audio output/input device, NPC brain mode, red-accent toggle. |
| ![title](screenshots/01_title.jpg) | Title screen. |
| ![prologue](screenshots/03_prologue_the_ribbon.jpg) | Prologue cinematic (the ribbon). |

## 5. Engagement & psychology upgrades (this pass)
Rationale and sources for each: **[PSYCHOLOGY.md](PSYCHOLOGY.md)**.

| | |
|---|---|
| ![echo](screenshots/31_echo_found_memory_fragment.jpg) | **Echoes**: 8 hidden memory fragments (the white diamond). Collecting shows a whisper of lore. Curiosity and collection, with one on a crumbling shard for the bold. |
| ![journal](screenshots/32_echoes_and_memories_journal.jpg) | **Echoes & memories** journal (`Tab`): found Echoes, each NPC's **trust**, and what they remember about you (relatedness). Unfound slots stay as "• • •". |
| ![journey](screenshots/33_journey_bar_and_echo_count_in_play.jpg) | **Journey bar** with lantern pips (goal-gradient): you always see how far you are. The Unmaking meter (bottom-right) shows the threat. |
| ![whisper](screenshots/35_death_whisper_supportive_not_punishing.jpg) | **Death whispers**: supportive, matched to how you died, and they say when you got *further than before*. After repeated deaths in a segment, **adaptive help** quietly slows the static. |
| ![shaders](screenshots/34_free_shaders_godrays_and_glitching_unmaking.jpg) | **Free shader effects** (pixi-filters): volumetric godrays on the backdrop, and the Unmaking's edge **glitches and tears** (more as it nears). |
| ![shock](screenshots/40_seal_hit_shockwave_shader.jpg) | **Shockwave shader** ripples through the scene when you strike the Seal. (Dash also gets a zoom-blur.) Toggle all in Settings → *Advanced light & glitch FX*. |

### Drop-in character styles (for the creative dev's art)
Switch live with **F3** or Settings → Character style. The same animated hero in four looks:

| | | | |
|---|---|---|---|
| ![procedural](screenshots/36_character_style_procedural.jpg) | ![chalk](screenshots/37_character_style_chalk.jpg) | ![ghost](screenshots/38_character_style_ghost.jpg) | ![frames](screenshots/39_character_style_frames.jpg) |
| built-in silhouette | chalk outline (sample, *parts* mode) | ghost white (sample, *parts* mode) | frames template (also swaps Vane for an NPC image) |

How to deliver art: **[SKINS.md](SKINS.md)**. Story content: **[CONTENT_GUIDE.md](CONTENT_GUIDE.md)**. Free resources: **[RESOURCES.md](RESOURCES.md)**.

## What was added in the earlier polish pass (and the reference behind each)
| Polish | Rule applied | Source |
|---|---|---|
| Hit-stop table (3 / 4 / 6 / 9 frames, capped per second) | Duration scales with magnitude; stacked hit-stop makes controls laggy | Game-feel & juice guide (Sakurai; Lin et al. 2022) |
| Trauma-based screen shake (`shake = trauma²`, smooth decay, no per-hit reset) | Nijman, *Art of Screenshake* | same |
| Squash & stretch (a few %), spring-smoothed pose parameters | Volume preserved; poses blended with springs, never snapped | Same guide; *Animation Bootcamp: An Indie Approach to Procedural Animation* (GDC) |
| Distinct particle signatures with a hard cap (dust, sparks, ash, rings, speed lines) | One signature per event type; budget emitters | same guide (Jonasson & Purho) |
| Slash VFX outlives recovery | Follow-through 2–5 frames without extending recovery | same guide |
| Enemy wind-up telegraph | Enemy anticipation = warning (>= reaction floor) | same guide |
| Contextual hints, one at a time, only at the moment of need | Players learn by doing, once, safely; text labels things, levels teach things; teach → test → combine | *Tutorial Design: Teaching Mechanics Without Walls of Text*; Game Developer, *Methods of creating invisible tutorials* |
| Eased UI motion (200–600 ms), hover/press feedback | Ease all non-instant changes; UI transitions 200–500 ms | game-feel guide |
