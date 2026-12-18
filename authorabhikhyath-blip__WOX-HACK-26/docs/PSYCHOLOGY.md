# Player psychology in THE SEVERANCE: what we apply, and why

We apply motivation research ethically: **no dark patterns** (no fake scarcity, streak guilt, paywalls, timers that punish you for leaving). Every helper is transparent and optional.

| Principle | Where it shows up in the game | Code / content |
|---|---|---|
| **Self-Determination Theory: competence** (Ryan & Deci 2000; Ryan, Rigby & Przybylski 2006) | Clear feedback on every action (hit-stop, particles, sound); **adaptive help**: after repeated deaths in one segment the static slows ~10% and damage drops ~12% per step (max 3 steps), reset at the next lantern. Peng et al. (2012) found dynamic difficulty adjustment raises felt competence. | `Level.assist`, `Boy.dmgScale`, `Game.assist`; toggle **Settings → Adaptive help** |
| **SDT: autonomy** | Many valid ways to talk to NPCs (type, click a thought, speak); several endings; optional Echoes; adaptive help can be turned off; character style choice | `Dialogue`, `story.json`, Settings |
| **SDT: relatedness** | NPCs **remember** what you said, quote it later, and the boss recalls your choices; "*Marrow will remember that*" callbacks; the **Echoes & memories** journal (`Tab`) shows each NPC's trust and what they recall | `sharedMemory`, `Game.openJournal`, `onNpcReply` |
| **Flow** (Csikszentmihalyi 1990): challenge matched to skill, clear goals, immediate feedback | One new mechanic at a time (teach, test, combine), forgiving inputs (coyote time, jump buffer), instant respawn, adaptive help keeps you out of frustration | `Tutor`, `TUNE`, level layout |
| **Goal-gradient effect** (Hull 1932; Kivetz et al. 2006): effort rises as the goal nears | A thin **journey bar** with lantern pips shows how far you are toward the Seal; each lantern lit is a visible step | `Menus.setJourney` |
| **Endowed progress** (Nunes & Drèze 2006) | The journey starts *with the first lantern already lit* and the first Echo sits a few steps from the start, so progress begins immediately | level data (`e1` at x=7.4) |
| **Collecting & curiosity** | 8 **Echoes** hide in the world (one on a crumbling shard, rewarding the bold); counts shown, found text kept in the journal; found-across-runs codex | `Level.echoes`, `story.json` |
| **Reframing failure** (growth mindset, Dweck 2006) | Death screen shows a *whisper* matched to the cause and, when you got further than last time, says so ("*Further than before.*"). Respawn is about 2 seconds. | `Game.whisper`, `story.json: whispers` |
| **Peak-end rule** (Kahneman et al. 1993) | The two things people remember: the **peak** (the First Discard quoting your own words, boss + shockwave/glitch effects) and the **end** (an ending that reflects your run, with a stats card and an "endings seen" codex) | boss intro, `Arbiter`, end screen |
| **Reward without punishment / clutch moments** | Surviving on a sliver of health triggers brief **slow motion** + heartbeat: tension that feels like a near-miss, not a penalty | `Game.slowT` |
| **Habituation** (repeated stimuli fade) | Sound samples get random pitch/volume variance; hit-stop and shake are capped and scaled so they stay punchy | `audio.ts`, `hitstop()` |
| **Cognitive load / attention** | One hint at a time, text only at the moment of need, no tutorial screens; a single clean HUD | `Tutor` |
| **Zeigarnik effect** (unfinished tasks linger) | Unfound Echoes show as "• • •" slots in the journal | `showJournal` |

## How to measure it (for the demo or a playtest)
- **Retries after first death** (should be high): watch whether players press on after the whisper.
- **Echoes found per run** and **endings seen**: curiosity and replay.
- **Deaths per segment before assist triggers**: tune `Math.floor(segDeaths / 2)` in `Game`.
- Ask testers: *"Describe in your own words what the dash does and why you'd use it"* (mental-model check from the teaching research).

## Sources
- Peng, Lin, Pfeiffer & Winn (2012), *Need satisfaction supportive game features as motivational determinants* (SDT-guided study; DDA and competence): https://selfdeterminationtheory.org/wp-content/uploads/2014/06/2012_PengLinPfeifferWinn_MP3.pdf
- Lennart Nacke, *The Psychology of Video Game Design* (overview of SDT in games): https://acagamic.medium.com/the-psychology-of-game-design-8e90002c1416
- Game-feel guide used for hit-stop, shake, squash & stretch, particles: https://github.com/rondorkerin/gamestack/blob/main/plugins/gamestack/skills/game-feel-and-juice/GUIDE.md
- Teaching without text: https://playtestquest.com/blog/tutorial-design-teach-without-text ; https://www.gamedeveloper.com/design/methods-of-creating-invisible-tutorials
- The remaining citations (Csikszentmihalyi 1990, Kahneman et al. 1993, Kivetz et al. 2006, Nunes & Drèze 2006, Dweck 2006, Ryan & Deci 2000, Ryan et al. 2006) are standard literature cited from memory: verify details before quoting them on a slide.
