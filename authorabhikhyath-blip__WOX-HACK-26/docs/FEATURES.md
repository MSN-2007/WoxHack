# Feature guide (every mechanic and number)

## Controls
| Action | Keyboard / mouse | Controller | Cost |
|---|---|---|---|
| Move | A D / arrows | Left stick, D-pad | free |
| Jump (hold = higher, coyote time 0.1 s, buffered 0.12 s) | Space, W | A | free |
| Crouch / anchor in wind | S | stick down | free (regen x1.35) |
| Light attack | J, left click | X | 14 |
| Heavy attack | L, right click | RB | 28 |
| Sprint (x1.55 speed) | hold Ctrl | hold RT | 15 per second |
| Sprint lunge | attack while sprinting | same | 18 |
| Plunge slam | in the air: S + attack | stick down + X | 22 |
| Dash (i-frames 0.17 s) | Shift | B, LT | 20 |
| Speak, touch mask, hold lever | E | Y | free |
| Pause, NPC Brain Inspector, hit boxes | Esc, F2, F4 | Start, Back | |

## Movement feel
Tuned calmer after playtest: run 4.5 m/s, acceleration 72, brake 100, air 32. **Settings > Gameplay**: *Movement smoothing* (short input ramp), *Stick dead zone* (0 to 0.6) and *Dead zone type* (Radial, Axial, Off). A velocity dead zone zeroes tiny speeds at rest so the hero never creeps or jitters. The camera and hero now use the same interpolated position, which removes the relative shake.

**Lever (Weight of Trust):** stand within about 2.4 m of the plate and hold E (Y on a controller) for 1 s while Marrow holds his lever. Progress drains slowly if you let go, a prompt shows the percentage, and if Marrow's trust is below 60 the prompt tells you to speak to him first.

Older values: Run 4.7 m/s with 95 m/s² acceleration and a 130 m/s² brake (turn-arounds snap instead of sliding), air control 40, jump buffer 0.15 s, coyote time 0.13 s, jump cut 0.38, fall gravity x1.5, light attack wind-up 0.09 s and 60 % walk speed while swinging. Render interpolation blends the last two 60 Hz steps, so it stays smooth on 120/144 Hz screens. Run and sprint frames are synced to ground speed (no foot sliding), skin textures use mipmaps and pixel-snapped placement for a sharper image.

## Facing and animation polish
The hero faces the direction you steer, mid-air included. Only the wind-up and active frames of an attack lock the facing, so you can turn during recovery; sliding to a stop keeps the travel direction. Turning is a quick spring flip with a small squash and dust puff instead of a pop. The sprite leans into its speed (more when sprinting), breathes at rest, bobs slightly while running, and idle frames play slowly. Run frames stay synced to ground speed.

## Footprint and battery
Measured on the production build (`npm run build`, `node tools/measure.cjs`): about **658 KB** for everything the first session loads (297 KB gzipped JavaScript, about 64 KB of fonts, about 286 KB hero art), 5 requests, about 12 MB of JS memory, and the game logic costs about 0.05 ms per 60 Hz step (0.3 % of a frame). For comparison, the HTTP Archive Web Almanac 2025 median page is 2,412 KB on desktop and 2,164 KB on mobile; the 2024 median page ships 613 KB of JavaScript. Audio is synthesised, so there are no audio files. **Settings > Battery saver** caps rendering at 30 fps, turns off shader effects and bloom and uses 75 % render scale; the 60 Hz simulation keeps catching up, so gameplay is identical. The game suggests it when the browser reports an unplugged laptop below 60 %.

## Stamina
One shared pool of 100. It starts refilling 0.55 s after you last spent any. Run it to zero and you are **winded**: no sprint, attack or dash until it recovers to 30. The bar appears under LIFE only when it is not full, flashes white when an action is refused, and a hint explains it the first time you get low. Adaptive help (after repeated deaths) refills faster.

## Attacks
| Type | How | Damage | Reach | Timeline (wind-up / active / recover) | Notes |
|---|---|---|---|---|---|
| Light | tap | 1 | 1.75 m | 0.12 / 0.13 / 0.26 s | Turns aside a lunge (parry window) |
| Heavy | tap, slow | 2 | 2.25 m | 0.34 / 0.16 / 0.50 s | Charge glow on the hero, bigger arc, more knockback |
| Sprint lunge | attack while sprinting | 1 | 2.2 m | 0.07 / 0.17 / 0.40 s | Dashes forward at 9.5 m/s |
| Plunge | air + down + attack | 2 | below you, then 3.6 m wide on landing | until you land | Slam ring, dust, hit-stop |

Hollowed Stalkers have **3 HP** and show a bar once engaged or hurt. The boss shows a shield bar and three Seal pips. Damage numbers float up from every hit (crits are larger), and the damage you take is shown above the hero.

## Hit boxes
Hero hurt box 0.44 x 1.28 m, stalker 0.44 x 1.24 m. An attack's box exists only during its **active** frames. One swing hits each enemy once. Press **F4** to see them live.

## Puzzles
1. **Mirror Gate** (Vane): free-text conversation. Catch his lie about the Festival, he names the true mask.
2. **Weight of Trust** (Marrow): trust 60 or more and he holds his lever while you hold yours. Threaten him and the bridge collapses (an alternate parkour route opens).
3. **Inverted Hourglass** (Sera's trial, new): six cells of 3.2 m, alternating ground and raised blocks. Spikes grow in one lane, the other lane flickers for the last second, then they swap (every 3.4 s). Spikes hurt (30), they do not kill. A giant hourglass overhead drains as the flip approaches. Sera knows the rule and the AI telemetry includes the current lane.
4. **Lock of the Clean Slate** (the Arbiter): your final answer picks the ending.

Other hazards: crumbling Memory Shards, Pendulum Bells (dash through), Erasure Winds (crouch), falling rubble, the Unmaking (lethal wall that speeds up when you stand still).

## Onboarding (first run, about 60 seconds, skippable)
1. **Welcome**: three ideas only (run forward, talk to everyone, fight smart).
2. **Try the controls**: every key lights up as you press it (keyboard, mouse or controller, detected automatically), with a counter.
3. **Three bars**: animated LIFE, STAMINA and UNMAKING with one sentence each.
4. **Make it comfortable**: Gentle / Standard / Intense presets, volume, screen shake, adaptive help, shader effects, spoken replies. Applied live.

Afterwards hints appear **only at the moment of need** (move, jump, sprint, blade, heavy, stamina, dash, crouch, speak, hourglass) and vanish when you do the thing. `Title -> Guided tour` replays it. Comfort choices persist.

## Comfort and accessibility
Screen shake slider (0 to 100 %), shader effects off switch (also disables the lightning flash), film grain, render scale for weaker machines, adaptive assist (can be turned off), supportive death whispers, infinite checkpoints, all hints device-aware, full controller support, no time pressure inside conversations.

## Environment
Layered Limbo-style scenery: far and mid skyline with godrays, two fog banks, hanging chains, light beams, upward rain (denser deeper in the level and near the Unmaking), fireflies that thin out as the static approaches, rare distant lightning with thunder, a glitching Unmaking wall, flickering lanterns, a living vignette. Zones change the camera zoom and the mood.

## Character art
The artist's sprite sheet is the default hero (`hero-sheet` skin). F3 cycles styles live. See `docs/SKINS.md`.
