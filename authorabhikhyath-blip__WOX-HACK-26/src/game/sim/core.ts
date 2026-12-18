// Pure simulation (no rendering): planck.js world + shared constants. Runs headless in Node for tests.
import * as planck from 'planck';
export { planck };
export const Vec2 = planck.Vec2;
export const DT = 1 / 60;
export const GRAVITY = 26;           // m/s^2 (y points DOWN, same as the screen)
export const CAT = { WORLD: 1, BOY: 2, PROP: 4, ENEMY: 8, ROPE: 16, RAG: 32, SENSOR: 64 };

/** Data tuning in one place: tweak feel here. */
export const TUNE = {
  runSpeed: 4.5, accelGround: 72, accelAir: 32, brake: 100, jump: 9.4, jumpCut: 0.38, coyote: 0.13, buffer: 0.15,
  hangGravity: 0.6, fallGravity: 1.5, grabSpeed: 0.42, pumpForce: 10,
  boyW: 0.44, boyH: 1.28,
  swingWindup: 0.16, swingActive: 0.14, swingRecover: 0.32, swingReach: 1.75,
  throwSpeed: 15.5, invuln: 0.9,
  dashSpeed: 13.5, dashTime: 0.17, dashCd: 0.7,
  stamina: { max: 100, regen: 34, delay: 0.55, resume: 30, sprintDrain: 15, sprintMult: 1.55, dash: 20 },
  atk: {
    light: { windup: 0.09, active: 0.13, recover: 0.2, reach: 1.75, h: 0.6, dmg: 1, cost: 14, kb: 6 },
    heavy: { windup: 0.34, active: 0.16, recover: 0.5, reach: 2.25, h: 0.78, dmg: 2, cost: 28, kb: 10 },
    sprint: { windup: 0.07, active: 0.17, recover: 0.4, reach: 2.2, h: 0.62, dmg: 1, cost: 18, kb: 9, lunge: 9.5 },
    plunge: { windup: 0, active: 9, recover: 0.25, reach: 0, h: 0, dmg: 2, cost: 22, kb: 8, speed: 17 },
  },
  dmg: { stalker: 20, bell: 25, rubble: 18, shock: 25, fall: 25 },
};

export type SimEvent =
  | { t: 'land'; v: number } | { t: 'jump' } | { t: 'step'; mat: string } | { t: 'hurt'; amount: number } | { t: 'die'; cause: string }
  | { t: 'swing'; kind?: string } | { t: 'hit'; who: string; x?: number; y?: number; amount?: number; crit?: boolean } | { t: 'noStamina' } | { t: 'slam'; x: number; y: number } | { t: 'exhausted' } | { t: 'hgFlip'; lethal: number } | { t: 'dash' } | { t: 'pickup'; what: string } | { t: 'lantern'; id: number }
  | { t: 'rope' } | { t: 'grab' } | { t: 'chime' } | { t: 'shatter' } | { t: 'gate' } | { t: 'maskWrong' } | { t: 'maskRight' } | { t: 'bridge'; state: string }
  | { t: 'rubble' } | { t: 'wind' } | { t: 'kill'; who: string; x?: number; y?: number } | { t: 'growl'; who: string } | { t: 'wave' } | { t: 'sealHit'; left: number }
  | { t: 'bossStart' } | { t: 'bossIntro' } | { t: 'arbiter' } | { t: 'zone'; name: string } | { t: 'wallHit' } | { t: 'thud'; v: number } | { t: 'echo'; id: string };

export type AtkKind = 'light' | 'heavy' | 'sprint' | 'plunge';

export function makeWorld() {
  return new planck.World({ gravity: new Vec2(0, GRAVITY) });
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
