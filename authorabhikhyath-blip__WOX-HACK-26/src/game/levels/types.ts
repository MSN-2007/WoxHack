export type Pt = [number, number];
export interface ShardDef { id: string; x: number; y: number; w: number; group: 'main' | 'alt' }
export interface BellDef { x: number; y: number; len: number; amp: number; period: number; phase: number }
export interface WindDef { x0: number; x1: number; period: number; duty: number }
export interface LevelDef {
  spawn: Pt; killY: number;
  ground: { pts: Pt[] }[];
  echoes: { id: string; x: number; y?: number }[];   // collectible memory fragments (text in story.json)
  blocks: { x: number; w: number; h: number }[];   // low static obstacles (teach the jump)
  shards: ShardDef[]; bells: BellDef[]; winds: WindDef[];
  stalkers: { id: string; x: number; range: number }[];
  lanterns: { x: number }[];                       // index = checkpoint id
  blade: { x: number };
  gate: { x: number; masks: number[] };            // Mirror Gate (puzzle 1)
  bridge: { x0: number; x1: number; plateX: number; marrowX: number };   // puzzle 2
  hourglass?: { x0: number; cells: number; w: number; raise: number; period: number; tele: number };   // puzzle 3: Inverted Hourglass (Sera)
  rubbleZone: [number, number];
  npcs: { id: string; x: number; talkRange: number }[];
  boss: { triggerX: number; x: number; sealX: number };
  wall: { startX: number; speeds: { x: number; v: number }[] };
  zones: { x: number; name: string; objective: string }[];
  zoom: { x: number; z: number }[];
}
