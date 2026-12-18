import { Graphics } from 'pixi.js';

export interface Skel { hip: { x: number; y: number }; sh: { x: number; y: number }; head: { x: number; y: number }; legs: { hip: { x: number; y: number }; knee: { x: number; y: number }; foot: { x: number; y: number } }[]; arms: { sh: { x: number; y: number }; el: { x: number; y: number }; hand: { x: number; y: number } }[]; blade: { a: { x: number; y: number }; b: { x: number; y: number } } | null; headR: number }
/** A Graphics stand-in that ignores all drawing: lets the rig compute joints for sprite-based skins without painting polygons. */
export const NullG: any = new Proxy({}, { get: () => (..._a: unknown[]) => NullG });

export interface Pose {
  skel?: Skel;
  x: number; y: number;               // feet position (world metres, y down)
  facing: 1 | -1; scale?: number;
  phase?: number; speed?: number;     // gait
  air?: number;                       // vy (negative = rising), undefined when grounded
  lean?: number; crouch?: number; swing?: number; // swing progress 0..1 or -1
  dash?: boolean; hurt?: boolean; hold?: boolean; stab?: boolean; talk?: boolean; t?: number;
  blade?: boolean; oneArm?: boolean; hood?: number; cloak?: number; blindfold?: boolean; hunch?: number; eyes?: boolean; long?: number;
  color?: number; alpha?: number;
}
const P = (x: number, y: number) => ({ x, y });
function limb(g: Graphics, a: { x: number; y: number }, b: { x: number; y: number }, w0: number, w1: number, col: number, al: number) {
  const dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; const nx = -dy / l, ny = dx / l;
  g.poly([a.x + nx * w0 / 2, a.y + ny * w0 / 2, b.x + nx * w1 / 2, b.y + ny * w1 / 2, b.x - nx * w1 / 2, b.y - ny * w1 / 2, a.x - nx * w0 / 2, a.y - ny * w0 / 2]).fill({ color: col, alpha: al });
  g.circle(a.x, a.y, w0 / 2).fill({ color: col, alpha: al }); g.circle(b.x, b.y, w1 / 2).fill({ color: col, alpha: al });
}
function ik(hip: { x: number; y: number }, foot: { x: number; y: number }, l1: number, l2: number, bend: number) {
  let dx = foot.x - hip.x, dy = foot.y - hip.y; let d = Math.hypot(dx, dy); const max = l1 + l2 - 0.001; if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); const ux = dx / d, uy = dy / d;
  return P(hip.x + ux * a + -uy * h * bend, hip.y + uy * a + ux * h * bend);
}

/** Draws an articulated silhouette. Returns the head centre (for eye glow) and the blade tip. */
export function drawFigure(g: Graphics, o: Pose): { head: { x: number; y: number }; tip: { x: number; y: number } | null; hand: { x: number; y: number } | null } {
  const s = o.scale ?? 1; const f = o.facing; const col = o.color ?? 0x000000; const al = o.alpha ?? 1; const t = o.t ?? 0;
  const sp = Math.min(1, o.speed ?? 0); const ph = o.phase ?? 0; const crouch = o.crouch ?? 0; const hunch = o.hunch ?? 0;
  const legL = 0.31 * s, bob = (o.air === undefined ? Math.abs(Math.sin(ph)) * 0.03 * sp * s + (sp < 0.1 ? Math.sin(t * 2.2) * 0.008 : 0) : 0);
  const hipY = o.y - (legL * 2 - crouch * 0.22 * s) - bob; const lean = (o.lean ?? 0) + (o.dash ? 0.5 : 0) + (o.hurt ? -0.35 : 0) + sp * 0.12 + hunch * 0.3;
  const hip = P(o.x, hipY); const torsoLen = 0.42 * s; const sh = P(hip.x + Math.sin(lean) * f * torsoLen, hip.y - Math.cos(lean) * torsoLen);
  const neck = P(sh.x + Math.sin(lean * 1.2) * f * 0.06 * s, sh.y - 0.07 * s); const head = P(neck.x + f * 0.015 * s, neck.y - 0.1 * s - hunch * 0.0);
  // legs
  const ground = o.y; const mkFoot = (i: number) => {
    if (o.air !== undefined) { const up = o.air < 0; return i === 0 ? P(o.x + f * 0.16 * s, ground - (up ? 0.28 : 0.04) * s) : P(o.x - f * 0.12 * s, ground - (up ? 0.12 : 0.0) * s); }
    if (o.dash) return i === 0 ? P(o.x + f * 0.34 * s, ground - 0.04) : P(o.x - f * 0.3 * s, ground - 0.12 * s);
    if (crouch > 0.5) return i === 0 ? P(o.x + f * 0.2 * s, ground) : P(o.x - f * 0.14 * s, ground);
    const p2 = ph + i * Math.PI; return P(o.x + Math.sin(p2) * 0.3 * sp * s * f + (sp < 0.1 ? (i ? -0.07 : 0.07) * s : 0), ground - Math.max(0, Math.cos(p2)) * 0.15 * sp * s);
  };
  for (let i = 1; i >= 0; i--) { const foot = mkFoot(i); const knee = ik(hip, foot, legL, legL, f); o.skel?.legs.push({ hip, knee, foot }); limb(g, hip, knee, 0.1 * s, 0.075 * s, col, al); limb(g, knee, foot, 0.075 * s, 0.05 * s, col, al); g.poly([foot.x - 0.04 * s, foot.y + 0.01, foot.x + f * 0.13 * s, foot.y + 0.01, foot.x + f * 0.12 * s, foot.y - 0.03 * s, foot.x - 0.04 * s, foot.y - 0.04 * s]).fill({ color: col, alpha: al }); }
  // cloak (long coat / hood) drawn behind torso
  if (o.cloak) { const c = o.cloak; const sway = Math.sin(t * 1.4) * 0.03 + (-f * sp * 0.15); g.poly([sh.x - 0.12 * s, sh.y, sh.x + 0.12 * s, sh.y, hip.x + 0.2 * s * c + sway, o.y - 0.02, hip.x - 0.2 * s * c + sway, o.y - 0.02]).fill({ color: col, alpha: al }); }
  // torso
  if (o.skel) { o.skel.hip = hip; o.skel.sh = sh; o.skel.head = head; o.skel.headR = 0.115 * s; }
  limb(g, hip, sh, 0.19 * s, 0.22 * s, col, al);
  // arms
  const shoulder = P(sh.x, sh.y + 0.03 * s); const armL = 0.24 * s;
  const mkHand = (i: number): { x: number; y: number } => {
    if (o.swing !== undefined && o.swing >= 0 && i === 0) { const p = o.swing; const ang = p < 0.3 ? -2.3 + p * 1.2 : -2.0 + (p - 0.3) * 6.0; return P(shoulder.x + Math.cos(ang) * f * 0.5 * s * (f > 0 ? 1 : 1) * 1, shoulder.y + Math.sin(ang) * 0.5 * s); }
    if (o.dash) return i === 0 ? P(shoulder.x + f * 0.5 * s, shoulder.y + 0.06 * s) : P(shoulder.x - f * 0.32 * s, shoulder.y + 0.1 * s);
    if (o.hold) return P(shoulder.x + f * 0.42 * s, shoulder.y + 0.22 * s + i * 0.04);
    if (o.air !== undefined) return P(shoulder.x + (i ? -1 : 1) * 0.32 * s * f, shoulder.y - 0.06 * s + (o.air > 0 ? 0.1 : -0.12) * s);
    if (o.stab && i === 0) return P(shoulder.x + f * 0.2 * s, shoulder.y + 0.55 * s);
    if (o.talk && i === 0) return P(shoulder.x + f * 0.4 * s, shoulder.y + 0.05 * s + Math.sin(t * 7) * 0.04);
    const p2 = ph + (i ? 0 : Math.PI); return P(shoulder.x + Math.sin(p2) * 0.18 * sp * s, shoulder.y + 0.42 * s - Math.abs(Math.cos(p2)) * 0.02 * s);
  };
  let tip: { x: number; y: number } | null = null; let hand0: { x: number; y: number } | null = null;
  for (let i = 1; i >= 0; i--) {
    if (o.oneArm && i === 1) continue; const hand = mkHand(i); if (i === 0) hand0 = hand; const el = ik(shoulder, hand, armL, armL, -f); o.skel?.arms.push({ sh: shoulder, el, hand }); limb(g, shoulder, el, 0.065 * s, 0.05 * s, col, al); limb(g, el, hand, 0.05 * s, 0.04 * s, col, al);
    if (i === 0 && o.blade) { // chipped blade
      let dir: { x: number; y: number };
      if (o.swing !== undefined && o.swing >= 0) dir = { x: hand.x - shoulder.x, y: hand.y - shoulder.y }; else if (o.stab) dir = { x: 0.15 * f, y: 1 }; else if (o.dash) dir = { x: f, y: 0.05 }; else dir = { x: f * 0.7, y: 0.45 };
      const l = Math.hypot(dir.x, dir.y) || 1; dir = { x: dir.x / l, y: dir.y / l }; const bl = 0.85 * s; tip = P(hand.x + dir.x * bl, hand.y + dir.y * bl); if (o.skel) o.skel.blade = { a: hand, b: tip };
      limb(g, hand, tip, 0.045 * s, 0.015 * s, 0x000000, al);
      g.poly([hand.x + dir.x * bl * 0.5 - dir.y * 0.03 * s, hand.y + dir.y * bl * 0.5 + dir.x * 0.03 * s, hand.x + dir.x * bl * 0.62 - dir.y * 0.005, hand.y + dir.y * bl * 0.62 + dir.x * 0.005, hand.x + dir.x * bl * 0.5, hand.y + dir.y * bl * 0.5]).fill({ color: 0x555555, alpha: 0.9 });
    }
  }
  // hood / head
  g.circle(head.x, head.y, 0.115 * s).fill({ color: col, alpha: al });
  if (o.hood) g.poly([head.x - 0.17 * s * o.hood, head.y + 0.05 * s, head.x - f * 0.02, head.y - 0.19 * s * o.hood, head.x + 0.17 * s * o.hood, head.y + 0.05 * s, head.x + 0.05 * s, sh.y]).fill({ color: col, alpha: al });
  if (o.blindfold) g.rect(head.x - 0.12 * s, head.y - 0.03 * s, 0.24 * s, 0.045 * s).fill({ color: 0xdddddd, alpha: 0.95 });
  return { head, tip, hand: hand0 };
}

export function drawEyes(g: Graphics, head: { x: number; y: number }, f: 1 | -1, s = 1, bright = 1) {
  g.ellipse(head.x + f * 0.07 * s, head.y - 0.01 * s, 0.026 * s, 0.036 * s).fill({ color: 0xffffff, alpha: bright });
  g.ellipse(head.x + f * 0.015 * s, head.y - 0.01 * s, 0.022 * s, 0.032 * s).fill({ color: 0xffffff, alpha: bright * 0.9 });
}
