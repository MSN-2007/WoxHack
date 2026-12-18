// "THE SEVERANCE — FORWARD ONLY": MVP level built from the story devs' script.
// Coordinates in metres, y points DOWN, flat ground at G. Edit zones/NPC spots/obstacles here.
import type { LevelDef } from './types';

const G = 8.0;
export const severance: LevelDef = {
  spawn: [4, G - 0.7], killY: 24,
  ground: [
    { pts: [[-24, G], [13, G]] },                       // Zone 1 start: the cliff edge
    { pts: [[35, G], [176, G]] },                       // after the Ash Bridge: gate, bells, wind
    { pts: [[194, G], [264, G]] },                      // beyond the chasm: Sera, the Seal
  ],
  echoes: [
    { id: 'e1', x: 7.4 }, { id: 'e2', x: 22.5, y: G - 2.0 }, { id: 'e3', x: 47 }, { id: 'e4', x: 74 },
    { id: 'e5', x: 108 }, { id: 'e6', x: 152 }, { id: 'e7', x: 205 }, { id: 'e8', x: 243 },
  ],
  blocks: [{ x: 9.5, w: 0.7, h: 0.95 }],                // TEACH: a low wall you must jump (hold jump = higher)
  shards: [                                             // Memory Shards: shatter if you linger
    { id: 'a1', x: 17, y: G, w: 3.4, group: 'main' }, { id: 'a2', x: 22.5, y: G - 0.7, w: 3.2, group: 'main' },
    { id: 'a3', x: 28, y: G, w: 3.2, group: 'main' }, { id: 'a4', x: 32.2, y: G - 0.4, w: 3.0, group: 'main' },
    { id: 'b1', x: 179, y: G, w: 2.6, group: 'alt' }, { id: 'b2', x: 183.2, y: G - 0.9, w: 2.4, group: 'alt' },   // Marrow's emergency parkour
    { id: 'b3', x: 187.4, y: G - 0.2, w: 2.4, group: 'alt' }, { id: 'b4', x: 191.2, y: G - 0.8, w: 2.4, group: 'alt' },
  ],
  bells: [                                              // Pendulum Bells: time your run after the chime
    { x: 112, y: -1.2, len: 8.7, amp: 0.85, period: 3.6, phase: 0 },
    { x: 124, y: -1.2, len: 8.7, amp: 0.85, period: 3.0, phase: 1.3 },
    { x: 136, y: -1.2, len: 8.7, amp: 0.85, period: 3.3, phase: 2.4 },
  ],
  winds: [{ x0: 142, x1: 168, period: 5.5, duty: 0.4 }],   // Erasure Winds: crouch to anchor
  stalkers: [
    { id: 's1', x: 50, range: 4 }, { id: 's2', x: 64, range: 4 },
    { id: 's3', x: 118, range: 4 }, { id: 's4', x: 150, range: 4 },
  ],
  lanterns: [{ x: 2 }, { x: 72 }, { x: 99 }, { x: 140 }, { x: 170 }, { x: 207 }, { x: 236 }],
  blade: { x: 41 },                                       // found AFTER the crossing: move -> jump -> (test) shards -> blade -> stalkers
  gate: { x: 92.5, masks: [87.2, 88.8, 90.4] },          // Puzzle 1: only Vane knows which mask
  bridge: { x0: 176, x1: 194, plateX: 174.2, marrowX: 196.5 },   // Puzzle 2: the Weight of Trust
  hourglass: { x0: 215, cells: 6, w: 3.2, raise: 1.2, period: 3.4, tele: 1.0 },   // Puzzle 3: the Inverted Hourglass, two lanes, spikes that flip
  rubbleZone: [166, 176],
  npcs: [{ id: 'vane', x: 83, talkRange: 9 }, { id: 'marrow', x: 196.5, talkRange: 24 }, { id: 'sera', x: 212, talkRange: 7 }, { id: 'discard', x: 252, talkRange: 40 }],
  boss: { triggerX: 240, x: 252, sealX: 259 },
  wall: { startX: -18, speeds: [{ x: -1e9, v: 1.0 }, { x: 95, v: 1.15 }, { x: 195, v: 1.55 }] },
  zones: [
    { x: 0, name: 'THE ASH BRIDGE', objective: 'Forward only.' },
    { x: 70, name: 'THE MIRROR GATE', objective: 'The gatekeeper knows the way.' },
    { x: 96, name: 'THE CLOCKWORK CHASM', objective: 'Time the bells.' },
    { x: 168, name: 'THE WEIGHT OF TRUST', objective: 'He will not cross alone.' },
    { x: 200, name: 'THE INVERTED HOURGLASS', objective: 'Stand where the spikes are not.' },
    { x: 237, name: 'THE SEAL OF UNMAKING', objective: 'Reach the Seal.' },
  ],
  zoom: [{ x: 0, z: 1.2 }, { x: 14, z: 1.0 }, { x: 60, z: 0.95 }, { x: 100, z: 0.95 }, { x: 170, z: 0.85 }, { x: 200, z: 0.95 }, { x: 240, z: 0.78 }],
};
