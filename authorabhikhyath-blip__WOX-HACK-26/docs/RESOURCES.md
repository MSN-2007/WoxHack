# Free resources: what we use, what we found, how to add more

## Used in the game (all free / open source)
| Resource | Licence | Used for |
|---|---|---|
| [PixiJS v8](https://pixijs.com) | MIT | rendering and per-layer filters |
| [pixi-filters v6](https://pixijs.io/filters/docs/) | MIT | **godray** light shafts on the backdrop, **glitch** tearing on the Unmaking, **shockwave** on Seal hits, **zoom blur** on dash (toggle: Settings → Advanced light & glitch FX) |
| [planck.js](https://github.com/piqnt/planck) | MIT | Box2D physics, ropes, ragdoll |
| Cormorant Garamond, Jost (via `@fontsource`) | SIL OFL | typography |
| Web Speech API, Web Audio API | browser built-ins | NPC voices, voice input, synthesized sound |
| [OpenRouter](https://openrouter.ai) free models | per-model | NPC brains (auto-discovered, failover) |

## Free assets found for the team (optional, check each page's licence before use)
Found via itch.io search through Firecrawl. **None are bundled**; download them yourself, then see "Adding sound packs".
| Pack | Why | Link |
|---|---|---|
| Dark Dungeon SFX, Free Starter Pack | atmospheric sounds ("100% royalty-free") | https://darkdungeonaudio.itch.io/dark-dungeon-sfx-free-starter-pack |
| Cave Atmosphere / SFX | dark spacious ambience | https://signaturep.itch.io/cave-atmospheresfx |
| Interface SFX Pack 1 (**CC0**) | menu/confirm sounds, rated 4.85 | https://obsydianx.itch.io/interface-sfx-pack-1 |
| Soft Interface, 8 free UI sounds | "commercial project use included" | https://hushframeaudio.itch.io/soft-interface-free-ui-sounds |
| Quiet UI, six free interface sounds | tonal UI | https://bitpotential.itch.io/quiet-ui-free-sampler |
| Dark Atmospheric Music (free tracks) | not used (the game is deliberately music-free, like Limbo) but available | https://juanjosound.itch.io/dark-atmospheric-music-pack-nowhere |
| Character Silhouettes (RAIT Visual Works) | silhouette style reference for the art dev | https://witching-metal.itch.io/character-silhouettes-bureaucrats |

## Adding sound packs (no code)
1. Put `.wav/.ogg/.mp3` files in `public/audio/`.
2. List them in `public/audio/manifest.json` by sound name, e.g. `{ "hit": ["hit1.wav","hit2.wav"], "chime": ["bell.mp3"] }`.
   Names: `jump land step swing dash hit hurt die pickup lantern chime shatter gate maskWrong maskRight rubble gust growl wave seal select confirm bridge`.
3. Reload. Listed names use the samples (with random pitch/volume variation so repeats don't fatigue); the rest stay synthesized.

## MCP / connector search (what exists, honestly)
Searched the connector directory for game development, sprites, animation, sound and image generation. There is **no connected game-asset MCP**; matches were video editors, sandbox VMs and a literature search. What did work: **Firecrawl** (web search, the itch.io and CraftPix asset catalogs, PixiJS docs) and **Notion** (connected). The ElevenLabs connector is available but intentionally **not used**, as requested.

## Shared by the team
- **[Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios)** (MIT): a Claude Code project *template* with 49 specialist agents, 75 workflow skills (`/prototype`, design docs, reviews, sprint planning) and hooks. It is built to **start a new project from**, with its own folder layout (`design/`, `production/`, `.claude/`), so we did **not** merge it into this repo. Worth borrowing: its one-page game brief and design-doc templates, its idea of a review pass by role (design, art, QA) before milestones, and `/prototype` for fast one-off experiments. Best use: the other dev runs it in a **separate scratch folder** to draft story/design docs, then copies the results into `docs/story/`.

## Ideas that fit later
- Free skeletal tools: Spine/DragonBones need paid or export steps; our `parts` mode covers the same need for free.
- More Pixi filters are available (e.g. `old-film`, `crt`, `kawase-blur`): same import pattern as in `view/world.ts`.

## Components and libraries used instead of writing from scratch
| Need | Used | Why |
|---|---|---|
| Rendering and shader filters | PixiJS v8, `pixi-filters` (godray, glitch, shockwave, zoom-blur) | GPU 2D, ready-made Limbo-style effects |
| Physics | planck.js (Box2D port) | joints, ropes, stable stacking, deterministic fixed step |
| Fonts | `@fontsource/cormorant-garamond`, `@fontsource/jost` | self-hosted, no CDN at demo time |
| Speech | Web Speech API | free, in the browser, no key |
| NPC language | OpenRouter free models behind a server proxy | zero cost, key never in the client |
| Sprite background removal | `scipy.ndimage` flood fill | no paid tool |
| Pitch deck | `pptxgenjs` | native .pptx with the game's theme |
| Game-feel rules | hit-stop, trauma shake, squash and stretch, coyote time, input buffering | from public game-feel write-ups (see `docs/PSYCHOLOGY.md`) |
