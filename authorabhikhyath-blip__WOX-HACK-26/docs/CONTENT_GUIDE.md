# Story & NPC content guide (for the storyteller)

Everything below is plain JSON/text. Run **`npm run validate`** after editing; it catches missing fields, bad values and unplaced Echoes.

## Files
| File | What it controls |
|---|---|
| `src/content/story.json` | Title text, the **prologue** beats, the three **endings**, the **death whispers** (shown on respawn), and the **Echo** texts |
| `src/content/npcs.json` | NPC personalities: persona, secret, **lore facts**, opening line, thought-chips, allowed `world_action`s, voice |
| `src/game/levels/severance.ts` | Where things are: zones & objectives, NPC positions, lanterns, obstacles, Echo positions |
| `public/skins/*` | Character art (see `docs/SKINS.md`) |

## Writing an NPC (npcs.json)
- **`lore` is the NPC's entire knowledge.** The AI may state only these facts as true, and says "I don't know" otherwise. Write **5 to 10 short, specific facts**; phrase *rules* as facts ("If the player corrects his Festival story he respects them").
- **`persona`**: voice and attitude in one or two sentences ("twitchy, fast-talking, stutters"). **`secret`**: what they never say until trust is earned.
- **`opening`**: the first line; make it a hook that invites a reply (a question, an accusation, a riddle).
- **`chips`**: 3-5 suggested thoughts the player can click. They are an on-ramp for people who don't know what to say; make them *different attitudes* (kind, defiant, curious).
- **`allowedActions`**: world effects this NPC may trigger (`OPEN_GATE`, `DROP_BRIDGE`, `JOIN_BOSS_FIGHT`). Trust gates apply: gate 50, bridge 60, boss help 50.
- **`trust0`**: starting trust (0-100). Cynical NPCs start low; scared ones mid.
- Keep dialogue **short** (max two sentences, enforced in the prompt). Sparse and cryptic fits the world.

## Writing death whispers & Echoes (story.json)
- **Whispers** appear on the respawn screen. They are matched to *how you died* (`wall`, `fall`, `bell`, `stalker`, `rubble`, `erasure`) and the first death and "further than before" cases. Tone: **supportive, never mocking**, with a nudge about the mechanic. (Players who feel "I can do better" retry; players who feel judged quit.)
- **Echoes** are 8 hidden memory fragments. Each is 1-2 sentences of lore; reward curiosity and give players a reason to look off the main path. To add one: add `{ "id", "title", "text" }` here **and** a position in `severance.ts` under `echoes: [...]`.

## Adding a brand-new NPC (needs a developer)
1. Add the card to `npcs.json`. 2. Place it in `severance.ts` `npcs: [...]`. 3. If it triggers a new world effect, add a case in `Level.applyWorldAction` (`src/game/sim/level.ts`). The art is picked up from a skin's `npcs` entry if you provide one.

## Testing your writing
- `npm run test:npc` runs the NPC behaviour checks (understanding, grounding, injection resistance, trust, endings).
- In game press **F2** (NPC Brain Inspector) to see the lore the AI retrieved, the trust change and the raw JSON. If an NPC says something wrong, the cause is almost always a missing or vague lore fact.
