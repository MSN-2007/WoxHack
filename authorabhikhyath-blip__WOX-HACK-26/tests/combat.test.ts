// Headless checks for the shared stamina pool, attack types, hit boxes and the Inverted Hourglass.
import { Level, freshSnapshot } from '../src/game/sim/level';
import { severance } from '../src/game/levels/severance';
import { TUNE, Vec2 } from '../src/game/sim/core';
import type { Actions } from '../src/game/systems/input';

const base = (): Actions => ({ x: 0, down: false, up: false, hop: false, interactHeld: false, grabHeld: false, throwPressed: false, aimStick: null, jumpHeld: false, jumpPressed: false, jumpReleased: false, attackPressed: false, interactPressed: false, commandPressed: false, pausePressed: false, inspectorPressed: false, helpPressed: false, journalPressed: false, aim: null });
let pass = 0, fail = 0; const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const mk = (keep = false) => { const L = new Level(severance, freshSnapshot(), {}); L.boy.hasBlade = true; L.boy.body.setPosition(new Vec2(78, severance.ground[1].pts[0][1] - 0.7)); if (!keep) L.stalkers = []; step(L, 20); L.wallX = -999; return L; };
const step = (L: Level, n: number, a: Partial<Actions> = {}) => { for (let i = 0; i < n; i++) { L.step({ ...base(), ...a }); L.events.length = 0; } };
const stepEv = (L: Level, a: Partial<Actions>) => { L.step({ ...base(), ...a }); const e = L.events.splice(0); return e; };

{ // sprint is faster and drains the shared pool; releasing it regenerates after a delay
  const L = mk(); step(L, 90, { x: 1 }); const run = L.boy.vx; ok(L.boy.stamina === 100, 'walking costs no stamina');
  const L2 = mk(); step(L2, 90, { x: 1, sprintHeld: true }); ok(L2.boy.vx > run * 1.3, `sprint faster (${L2.boy.vx.toFixed(2)} vs ${run.toFixed(2)})`); ok(L2.boy.stamina < 80, `sprint drains (${L2.boy.stamina.toFixed(0)})`);
  const s0 = L2.boy.stamina; step(L2, 120); ok(L2.boy.stamina > s0 + 20, 'stamina regenerates when resting');
}
{ // attacks cost stamina; running dry locks the pool until it recovers (exhausted), and the player is told
  const L = mk(); let told = false, n = 0; for (let i = 0; i < 700 && !told; i++) { const e = stepEv(L, { attackPressed: i % 4 === 0 }); if (e.some((q) => q.t === 'noStamina')) told = true; if (e.some((q) => q.t === 'swing')) n++; }
  ok(told, 'noStamina event fires when you cannot afford an attack'); ok(n >= 3 && n < 12, `a full bar buys a handful of swings (${n})`);
  const L2 = mk(); L2.boy.stamina = 0; L2.boy.exhausted = true; const e = stepEv(L2, { attackPressed: true }); ok(!e.some((q) => q.t === 'swing'), 'no attack while exhausted');
}
{ // hit boxes + damage: light = 1, heavy = 2 and bigger reach
  const L = mk(true); const s = L.stalkers[0]; s.body.setPosition(new Vec2(L.boy.pos.x + 1.5, L.boy.pos.y)); s.state = 'patrol'; s.body.setType('static');
  let ev: any[] = []; for (let i = 0; i < 40; i++) ev.push(...stepEv(L, { attackPressed: i === 0 })); const h = ev.find((q) => q.t === 'hit'); ok(!!h && h.amount === 1, 'light hits for 1'); ok(s.hp === 2, 'stalker hp 3 -> 2');
  const L2 = mk(true); const s2 = L2.stalkers[0]; s2.body.setPosition(new Vec2(L2.boy.pos.x + 2.1, L2.boy.pos.y)); s2.state = 'patrol'; s2.body.setType('static');
  ev = []; for (let i = 0; i < 60; i++) ev.push(...stepEv(L2, { heavyPressed: i === 0 })); const h2 = ev.find((q) => q.t === 'hit'); ok(!!h2 && h2.amount === 2 && h2.crit, 'heavy hits for 2 at longer reach (light reach would miss)');
  const L3 = mk(true); const s3 = L3.stalkers[0]; s3.body.setPosition(new Vec2(L3.boy.pos.x + 2.1, L3.boy.pos.y)); s3.state = 'patrol'; s3.body.setType('static'); ev = []; for (let i = 0; i < 40; i++) ev.push(...stepEv(L3, { attackPressed: i === 0 })); ok(!ev.some((q) => q.t === 'hit'), 'light attack does not reach 2.1m');
}
{ // sprint lunge: attack while sprinting
  const L = mk(); step(L, 60, { x: 1, sprintHeld: true }); const e = stepEv(L, { x: 1, sprintHeld: true, attackPressed: true }); const sw = e.find((q) => q.t === 'swing') as any; ok(sw?.kind === 'sprint', 'attack while sprinting is a lunge'); step(L, 2, { x: 1 }); ok(L.boy.vx > TUNE.runSpeed * 1.6, `lunge carries momentum (${L.boy.vx.toFixed(1)})`);
}
{ // plunge: attack + down in the air slams on landing
  const L = mk(); L.boy.body.setPosition(new Vec2(L.boy.pos.x, L.boy.pos.y - 3)); let slam = false, kind = ''; for (let i = 0; i < 120 && !slam; i++) { const e = stepEv(L, { attackPressed: i === 1, down: i >= 1 }); const s = e.find((q) => q.t === 'swing') as any; if (s) kind = s.kind; if (e.some((q) => q.t === 'slam')) slam = true; }
  ok(kind === 'plunge' && slam, 'plunge attack ends in a slam');
}
{ // Inverted Hourglass: standing in a lethal lane hurts, the safe lane does not
  const d = severance.hourglass!; const L = mk(); L.boy.body.setPosition(new Vec2(d.x0 + 1.5, severance.ground[2].pts[0][1] - 0.7)); const hp0 = L.boy.hp; step(L, 30); ok(L.boy.hp === hp0, 'ground lane is safe at the start');
  step(L, Math.round((d.period + 0.2) * 60)); ok(L.boy.hp < hp0, 'ground lane turns lethal after the flip');
}
{ // lever: holding E near the plate works even if you drift or hop a little; releasing for a moment does not reset progress
  const d = severance.bridge; const L = mk(); L.boy.body.setPosition(new Vec2(d.plateX - 1.9, severance.ground[1].pts[0][1] - 0.7)); step(L, 30); L.flags.metMarrow = true; L.setMarrowTrust(75);
  step(L, 30, { interactHeld: true }); step(L, 10); const h = L.bridge.hold; ok(h > 0.2, `progress survives a short release (${h.toFixed(2)})`); step(L, 90, { interactHeld: true, x: 0 });
  ok(L.bridge.state === 'extending' || L.bridge.state === 'open', `bridge extends after about a second of holding (${L.bridge.state})`);
}
{ // no jitter at rest: standing still keeps velocity exactly zero
  const L = mk(); step(L, 60, { x: 1 }); step(L, 90); ok(Math.abs(L.boy.vx) < 0.01, `rests at zero velocity (${L.boy.vx.toFixed(3)})`);
}
{ // facing follows the steering direction immediately, including mid-air and during attack recovery
  const L = mk(); step(L, 20, { x: 1 }); ok(L.boy.facing === 1, 'faces right when moving right'); step(L, 2, { x: -1 }); ok(L.boy.facing === -1, 'turns left the frame you steer left');
  step(L, 20, { x: 1 }); step(L, 1, { attackPressed: true }); step(L, 3, { x: -1 }); ok(L.boy.facing === 1, 'facing is locked during the wind-up of an attack'); step(L, 40, { x: -1 }); ok(L.boy.facing === -1, 'turns again as soon as the attack recovers');
  const L2 = mk(); L2.boy.body.setPosition(new Vec2(L2.boy.pos.x, L2.boy.pos.y - 2)); step(L2, 3, { x: -1 }); ok(L2.boy.facing === -1, 'turns in mid-air');
}
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
