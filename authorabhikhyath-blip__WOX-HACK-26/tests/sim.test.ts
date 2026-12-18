// Headless playthrough of the whole level using only the simulation (no browser). Run: npx tsx tests/sim.test.ts
import { Level, freshSnapshot } from '../src/game/sim/level';
import { severance } from '../src/game/levels/severance';
import type { Actions } from '../src/game/systems/input';

const base = (): Actions => ({ x: 0, down: false, up: false, hop: false, interactHeld: false, grabHeld: false, throwPressed: false, aimStick: null, jumpHeld: false, jumpPressed: false, jumpReleased: false, attackPressed: false, interactPressed: false, commandPressed: false, pausePressed: false, inspectorPressed: false, helpPressed: false, journalPressed: false, aim: null });
let L = new Level(severance, freshSnapshot());
let jh = false, deaths = 0; const cp: string[] = [];
function press(a: Partial<Actions>) { const x = { ...base(), ...a }; x.jumpPressed = !!x.jumpHeld && !jh; x.jumpReleased = !x.jumpHeld && jh; x.hop = x.jumpPressed && !x.up; jh = !!x.jumpHeld; L.step(x); for (const e of L.events.splice(0)) if (e.t === 'die') { deaths++; cp.push(`die(${e.cause})@${L.boy.pos.x.toFixed(0)}`); } if (deaths > 8) throw new Error('too many deaths: ' + cp.join(' ')); if (L.needsRespawn) { const f = { ...L.flags }; L = new Level(severance, L.snapshot(), f); } }
const log = (s: string) => console.log(`[t=${L.time.toFixed(0)}s] x=${L.boy.pos.x.toFixed(1)} y=${L.boy.pos.y.toFixed(2)} hp=${L.boy.hp.toFixed(0)} wallGap=${L.gap.toFixed(1)} ${s}`);

// ---- smart runner: jumps gaps / shards, slashes stalkers, times bells, anchors in wind
function runTo(x: number, max = 9000) {
  for (let i = 0; i < max && L.boy.pos.x < x; i++) {
    const b = L.boy, px = b.pos.x; let jump = false, atk = false, down = false;
    const gy = L.groundY(px + 1.6); const hasFloorAhead = L.shards.some((s) => s.state !== 'gone' && Math.abs(px + 0.55 - s.x) < s.w / 2) || L.def.ground.some((g) => px + 0.55 >= g.pts[0][0] && px + 0.55 <= g.pts[g.pts.length - 1][0]) || (L.bridge.body && px > 175 && px < 195);
    if (b.onGround && !hasFloorAhead) jump = true;
    for (const k of L.def.blocks) if (b.onGround && k.x - px > 0.2 && k.x - px < 1.5) jump = true;
    // hop up onto raised shards
    for (const s of L.shards) if (s.state !== 'gone' && s.y < b.pos.y + 0.64 - 0.3 && Math.abs(px + 1.6 - s.x) < s.w / 2 + 1) jump = jump || b.onGround;
    const st = L.stalkers.find((q) => q.state !== 'dying' && Math.abs(q.body.getPosition().x - px) < 2.0 && Math.abs(q.body.getPosition().y - b.pos.y) < 1.5); if (st) atk = true;
    // bells: dash (i-frames) as one approaches
    let dashNow = false; for (const bl of L.bells) if (Math.abs(bl.px - px) < 3.2 && Math.abs(bl.py - b.pos.y) < 3 && Math.abs(b.pos.x - bl.x) < 9) dashNow = true;
    const wait = false;
    if (L.windActive && px > 138 && px < 170) down = true;
    if (L.flags.bridgeOpen === undefined && px > 172.5 && !L.flags.bridgeOpen && !L.marrow.failed) { /* handled by scenario */ }
    press({ grabHeld: dashNow && i % 3 !== 0, x: wait || down ? 0 : 1, jumpHeld: jump || (!b.onGround && jh && b.vy < 0 && b.airT < 0.45), attackPressed: atk && i % 12 === 0, down });
  }
}

// ---- Puzzle 3 solver: stay on the safe lane; cross a lane boundary when the next cell is safe (or about to be)
function hourglass() {
  const d = L.def.hourglass; if (!d) return; runTo(d.x0 - 1.0); const x1 = d.x0 + d.cells * d.w;
  for (let k = 0; k < 6000 && L.boy.pos.x < x1 + 0.6 && !L.boy.dead; k++) {
    const b = L.boy, px = b.pos.x, H = L.hg; const i = Math.floor((px - d.x0) / d.w), n = i + 1; const tl = d.period - H.t; const nLethal = n < d.cells && n % 2 === H.phase;
    const edge = i < 0 || px > d.x0 + (i + 1) * d.w - 1.0; const go = !edge || n >= d.cells || (!nLethal && tl > 1.3) || (nLethal && tl < 0.5);
    const up = edge && go && n % 2 === 1 && n < d.cells;
    press({ x: go ? 1 : 0, jumpHeld: (up && b.onGround) || (!b.onGround && jh && b.vy < 0 && b.airT < 0.45) });
  }
}
function idle(n: number) { for (let i = 0; i < n; i++) press({ x: 0 }); }

// 1. Zone 1: blade, shards over the pit, stalkers
runTo(12); log('blade (should be false before the crossing)=' + L.boy.hasBlade);
runTo(36); log('crossed shards (hp ' + L.boy.hp + ')'); runTo(43); log('blade now=' + L.boy.hasBlade);
runTo(80); log('arrived at Vane; stalkers left ' + L.stalkers.filter((s) => s.state !== 'dying').length);
// 2. Puzzle 1: AI action OPEN_GATE (simulate Vane being convinced)
console.log('world_action ->', L.applyWorldAction('vane', 'OPEN_GATE', 60)); for (let i = 0; i < 200; i++) press({ x: 0 }); log('gate open=' + L.flags.gateOpen);
runTo(100); log('through the gate');
// 3. Zone 2: bells, winds, stalkers
runTo(176); log('at the chasm edge (bridge state ' + L.bridge.state + ')');
// 4. Puzzle 2: Marrow trust >= 60 -> holds lever; player holds E on the plate
L.flags.metMarrow = true; L.setMarrowTrust(75); console.log('marrow holding', L.marrow.holding);
walk(174.2); function walk(x: number) { for (let i = 0; i < 600 && Math.abs(L.boy.pos.x - x) > 0.3; i++) press({ x: L.boy.pos.x < x ? 1 : -1 }); }
for (let i = 0; i < 160 && L.bridge.state === 'idle'; i++) press({ x: 0, interactHeld: true }); for (let i = 0; i < 120; i++) press({ x: 0 });
log('bridge ' + L.bridge.state);
runTo(197); log('crossed the bridge');
// 5. Zone 3: Sera, boss
hourglass(); log('hourglass crossed, hp ' + L.boy.hp.toFixed(0)); runTo(236); log('boss intro? ' + L.boss.intro); L.startBoss(); L.allies.vane = true;
for (let i = 0; i < 4000 && !L.boss.arbiter && !L.boy.dead; i++) { const w = L.waves.find((q) => q.x > L.boy.pos.x && q.x - L.boy.pos.x < 3.4); const x = L.boy.pos.x; const st2 = L.stalkers.find((q) => q.state !== 'dying' && Math.abs(q.body.getPosition().x - x) < 2.0 && Math.abs(q.body.getPosition().y - L.boy.pos.y) < 1.5); press({ x: x < 257.2 ? 1 : 0, jumpHeld: !!w && L.boy.onGround, attackPressed: (x > 256 || !!st2) && i % 9 === 0 }); if (L.boy.dead) break; }
log(`boss: seal left=${L.boss.seal} arbiter=${L.boss.arbiter} shield=${L.boss.shield.toFixed(1)}`);
console.log('deaths:', deaths, cp.join(' '));

if (!L.boss.arbiter) { console.error('FAIL: boss/arbiter not reached'); process.exit(1); } console.log('PASS: full level playthrough reached the Arbiter');
