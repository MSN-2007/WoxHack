import { planck, Vec2, DT, CAT, TUNE, clamp, makeWorld, SimEvent } from './core';
import { Boy } from './boy';
import type { LevelDef } from '../levels/types';
import type { Actions } from '../systems/input';

export type Flags = Record<string, boolean | number | string>;
export interface Snapshot { lantern: number; killed: string[]; hasBlade: boolean; maxHp: number }
export const freshSnapshot = (): Snapshot => ({ lantern: 0, killed: [], hasBlade: false, maxHp: 100 });

export interface Stalker {
  id: string; body: planck.Body; home: number; range: number; hp: number; maxHp: number; state: 'patrol' | 'alert' | 'chase' | 'windup' | 'lunge' | 'stagger' | 'dying';
  t: number; dir: 1 | -1; stun: number; lungeCd: number; phase: number; hitFlash: number; fade: number;
}
export interface Shard { id: string; body: planck.Body | null; x: number; y: number; w: number; group: 'main' | 'alt'; state: 'solid' | 'crumbling' | 'gone'; t: number; fall: number }
export interface Bell { x: number; y: number; len: number; amp: number; period: number; phase: number; ang: number; px: number; py: number; lastSign: number }
export interface Wave { x: number; vx: number; w: number; h: number }
export interface Rubble { x: number; y: number; vy: number; tele: number; done: boolean }
export type BridgeState = 'idle' | 'extending' | 'open' | 'retracting' | 'collapsed';

export class Level {
  world = makeWorld(); boy!: Boy; stalkers: Stalker[] = []; shards: Shard[] = []; bells: Bell[] = []; waves: Wave[] = []; rubble: Rubble[] = [];
  events: SimEvent[] = []; time = 0; lantern = 0; killed = new Set<string>(); flags: Flags;
  lanternLit: boolean[] = []; shake = 0; wallX: number; wallBoost = 0; idleT = 0; inDialogue = false; zoneName = ''; talkingTo: string | null = null;
  gateBody: planck.Body | null = null; gateOpen = 0; gateOpening = false; maskCorrect: number; bladePicked = false;
  bridge = { state: 'idle' as BridgeState, t: 0, frac: 0, hold: 0, body: null as planck.Body | null };
  marrow = { trust: 20, holding: false, failed: false, rubbleT: 0 };
  hg = { phase: 1, t: 0, warn: false, on: false };
  allies = { vane: false, marrow: false, sera: false };
  boss = { active: false, started: false, intro: false, shield: 8, shieldMax: 8, seal: 3, waveT: 2.5, done: false, arbiter: false, flash: 0 };
  windActive = false; windT = 0; ended = false; needsRespawn = false; deadTimer = 0; pendingBreak: Shard[] = []; deathCause = ''; checkpointSnap: Snapshot;
  echoes: { id: string; x: number; y: number; taken: boolean }[] = []; assist = 0; swingsLanded = 0; ragdoll: { body: planck.Body; w: number; h: number; kind: 'head' | 'box' }[] = []; deathPos = new Vec2(0, 0);

  constructor(public def: LevelDef, snap: Snapshot = freshSnapshot(), flags: Flags = {}, assist = 0) {
    this.assist = assist;
    this.flags = { ...flags }; this.checkpointSnap = JSON.parse(JSON.stringify(snap)); this.lantern = snap.lantern;
    snap.killed.forEach((k) => this.killed.add(k)); this.maskCorrect = typeof flags.maskCorrect === 'number' ? flags.maskCorrect : 1; this.flags.maskCorrect = this.maskCorrect;
    const w = this.world;
    for (const c of def.ground) { const b = w.createBody({ type: 'static' }); b.createFixture({ shape: new planck.Chain(c.pts.map((p) => new Vec2(p[0], p[1])), false), friction: 0.8, filterCategoryBits: CAT.WORLD, filterMaskBits: 0xffff, userData: { kind: 'ground' } }); }
    for (const k of def.blocks) { const gy = this.groundYAt(def, k.x); const b = w.createBody({ type: 'static', position: new Vec2(k.x, gy - k.h / 2) }); b.createFixture({ shape: new planck.Box(k.w / 2, k.h / 2), friction: 0.4, filterCategoryBits: CAT.WORLD, filterMaskBits: 0xffff, userData: { kind: 'block' } }); }
    if (def.hourglass) { const h = def.hourglass; for (let i = 1; i < h.cells; i += 2) { const gx = h.x0 + (i + 0.5) * h.w; const gy2 = this.groundYAt(def, gx); const bb = w.createBody({ type: 'static', position: new Vec2(gx, gy2 - h.raise / 2) }); bb.createFixture({ shape: new planck.Box(h.w / 2, h.raise / 2), friction: 0.4, filterCategoryBits: CAT.WORLD, filterMaskBits: 0xffff, userData: { kind: 'ground' } }); } }
    for (const s of def.shards) { if (s.group === 'alt' && !this.flags.marrowFail) { this.shards.push({ ...s, body: null, state: 'gone', t: 0, fall: 0 }); continue; } this.shards.push({ ...s, body: this.makeShard(s.x, s.y, s.w), state: 'solid', t: 0, fall: 0 }); }
    for (const b of def.bells) this.bells.push({ ...b, ang: 0, px: b.x, py: b.y + b.len, lastSign: 0 });
    for (const s of def.stalkers) if (!this.killed.has(s.id)) this.stalkers.push(this.makeStalker(s.id, s.x, s.range));
    const taken = new Set<string>(String(flags.echoes ?? '').split(',').filter(Boolean)); this.echoes = def.echoes.map((e) => ({ id: e.id, x: e.x, y: e.y ?? this.groundYAt(def, e.x) - 1.15, taken: taken.has(e.id) }));
    this.lanternLit = def.lanterns.map((_, i) => i <= snap.lantern);
    this.gateBody = w.createBody({ type: 'static', position: new Vec2(def.gate.x, def.ground[1].pts[0][1] - 4.5) }); this.gateBody.createFixture({ shape: new planck.Box(0.6, 4.6), filterCategoryBits: CAT.WORLD, filterMaskBits: 0xffff, userData: { kind: 'gate' } });
    if (this.flags.gateOpen) { this.gateOpening = true; this.gateOpen = 9; this.gateBody.setPosition(new Vec2(def.gate.x, -50)); }
    this.bridge.state = this.flags.bridgeOpen ? 'open' : this.flags.marrowFail ? 'collapsed' : 'idle'; if (this.bridge.state === 'open') { this.bridge.frac = 1; this.makeBridgeBody(); }
    this.marrow.failed = !!this.flags.marrowFail;
    const lx = def.lanterns[snap.lantern].x; const sp = snap.lantern === 0 ? def.spawn : [lx + 1.2, def.ground[0].pts[0][1] - 0.7];
    this.boy = new Boy(w, sp[0], sp[1]); this.boy.dmgScale = 1 - 0.12 * assist; this.boy.assistRegen = 1 + 0.2 * assist; this.boy.hasBlade = snap.hasBlade || !!this.flags.hasBlade; this.boy.maxHp = snap.maxHp; this.boy.hp = snap.maxHp;
    this.wallX = snap.lantern === 0 ? def.wall.startX : Math.max(def.wall.startX, lx - 26);
    this.boss.seal = typeof flags.sealLeft === 'number' ? flags.sealLeft : 3; this.boss.started = !!this.flags.bossStarted; this.boss.active = false;
    w.on('begin-contact', (c) => this.contact(c, true)); w.on('end-contact', (c) => this.contact(c, false));
  }

  private groundYAt(d: LevelDef, x: number) { for (const c of d.ground) if (x >= c.pts[0][0] && x <= c.pts[c.pts.length - 1][0]) return c.pts[0][1]; return d.ground[0].pts[0][1]; }
  groundY(x: number): number {
    let best = Infinity;
    for (const c of this.def.ground) for (let i = 0; i < c.pts.length - 1; i++) { const [x0, y0] = c.pts[i], [x1, y1] = c.pts[i + 1]; if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && x1 !== x0) best = Math.min(best, y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)); }
    return best === Infinity ? this.def.ground[0].pts[0][1] : best;
  }
  private makeShard(x: number, y: number, w: number) { const b = this.world.createBody({ type: 'static', position: new Vec2(x, y + 0.2) }); b.createFixture({ shape: new planck.Box(w / 2, 0.2), friction: 0.9, filterCategoryBits: CAT.WORLD, filterMaskBits: 0xffff, userData: { kind: 'shard' } }); return b; }
  private makeBridgeBody() { const d = this.def.bridge; const y = this.def.ground[0].pts[0][1]; if (this.bridge.body) return; const b = this.world.createBody({ type: 'static', position: new Vec2((d.x0 + d.x1) / 2, y + 0.25) }); b.createFixture({ shape: new planck.Box((d.x1 - d.x0) / 2 + 0.3, 0.25), friction: 0.9, filterCategoryBits: CAT.WORLD, filterMaskBits: 0xffff, userData: { kind: 'bridge' } }); this.bridge.body = b; }
  private makeStalker(id: string, x: number, range: number): Stalker {
    const b = this.world.createBody({ type: 'dynamic', position: new Vec2(x, this.groundY(x) - 0.65), fixedRotation: true });
    b.createFixture({ shape: new planck.Box(0.22, 0.62), density: 60, friction: 0.2, filterCategoryBits: CAT.ENEMY, filterMaskBits: CAT.WORLD, userData: { kind: 'stalker' } });
    return { id, body: b, home: x, range, hp: 3, maxHp: 3, state: 'patrol', t: 0, dir: -1, stun: 0, lungeCd: 0, phase: 0, hitFlash: 0, fade: 1 };
  }
  private contact(c: planck.Contact, begin: boolean) {
    const fa = c.getFixtureA(), fb = c.getFixtureB(); const ua = fa.getUserData() as any, ub = fb.getUserData() as any;
    for (const [u, o] of [[ua, fb], [ub, fa]] as const) if (u?.kind === 'feet' && !o.isSensor()) { const boy = u.owner as Boy; boy.feet += begin ? 1 : -1; if (boy.feet < 0) boy.feet = 0; }
  }

  // ------------------------------------------------------------------ player actions
  /** Interact (E/Y): masks of the Mirror Gate. Returns true if something was used. */
  interact(): boolean {
    const b = this.boy; const g = this.def.gate;
    if (!this.flags.gateOpen && Math.abs(b.pos.x - g.x) < 6.5) {
      let bi = -1, bd = 0.9; g.masks.forEach((mx, i) => { const d = Math.abs(b.pos.x - mx); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) { if (bi === this.maskCorrect) { this.openGate(); this.events.push({ t: 'maskRight' }); } else { this.wallBoost = 7; this.shake = 0.6; this.events.push({ t: 'maskWrong' }); } return true; }
    }
    return false;
  }
  openGate() { if (this.flags.gateOpen) return; this.flags.gateOpen = true; this.gateOpening = true; this.events.push({ t: 'gate' }); }

  /** Apply the structured world_action emitted by an NPC brain (the PS 9.11 hook). */
  applyWorldAction(npc: string, action: string, trust: number): string {
    if (npc === 'vane') { if (action === 'OPEN_GATE') { this.openGate(); this.allies.vane = trust >= 50; return 'Mirror Gate opened'; } if (trust >= 50) this.allies.vane = true; }
    if (npc === 'marrow') { if (action === 'DROP_BRIDGE') { this.marrow.holding = trust >= 60 && !this.marrow.failed; return this.marrow.holding ? 'Marrow takes the lever' : 'Marrow hesitates'; } }
    if (npc === 'sera' && (action === 'JOIN_BOSS_FIGHT' || trust >= 50)) this.allies.sera = true;
    if (npc === 'marrow' && trust >= 60) this.allies.marrow = true;
    return '';
  }
  setMarrowTrust(t: number, delta = 0) {
    this.marrow.trust = t; this.flags.marrowTrust = t;
    if (this.flags.bridgeOpen || this.marrow.failed) return;
    if (t >= 60) this.marrow.holding = true;
    else if (t < 30 && delta < 0) this.failBridge();
    else if (t < 60) this.marrow.holding = false;
  }
  failBridge() { if (this.marrow.failed || this.flags.bridgeOpen) return; this.marrow.failed = true; this.marrow.holding = false; this.flags.marrowFail = true; this.bridge.state = 'collapsed'; this.events.push({ t: 'bridge', state: 'collapsed' }); this.shake = 0.9;
    for (const s of this.shards) if (s.group === 'alt' && s.state === 'gone' && !s.body) { s.body = this.makeShardLate(s); s.state = 'solid'; } }
  private makeShardLate(s: Shard) { return this.makeShard(s.x, s.y, s.w); }

  // ------------------------------------------------------------------ main step
  step(a: Actions) {
    const b = this.boy; this.time += DT;
    if (!b.dead) b.step(a);
    this.stepWall(a); this.stepGate(); this.stepShards(); this.stepBells(); this.stepWind(a); this.stepBridge(a); this.stepRubble(); this.stepHourglass(); this.stepBoss(); this.stepPickups();
    for (const s of this.stalkers) this.stepStalker(s);
    this.world.step(DT, 8, 3);
    for (const s of this.pendingBreak.splice(0)) { if (s.body) { this.world.destroyBody(s.body); s.body = null; } }
    if (b.dead && !this.ragdoll.length) this.spawnRagdoll();
    if (b.dead) { this.deadTimer += DT; if (this.deadTimer > 1.0) this.needsRespawn = true; }
    if (!b.dead && b.pos.y > this.def.killY) b.damage(0, b.pos.x, true, 'fall');
    this.events.push(...b.events); b.events = []; if (this.shake > 0) this.shake = Math.max(0, this.shake - DT);
    this.zoneNow();
  }
  private zoneNow() { let z = this.def.zones[0]; for (const q of this.def.zones) if (this.boy.pos.x >= q.x) z = q; if (z.name !== this.zoneName) { this.zoneName = z.name; this.events.push({ t: 'zone', name: z.name }); } }

  // ------------------------------------------------------------------ The Unmaking
  private stepWall(a: Actions) {
    const b = this.boy; if (b.dead || this.ended) return;
    const base = [...this.def.wall.speeds].reverse().find((s) => b.pos.x >= s.x)!.v;
    const moving = Math.abs(b.vx) > 0.8 || !b.onGround; this.idleT = moving ? 0 : this.idleT + DT; void a;
    let v = base * (1 - 0.1 * this.assist) * (this.idleT > 1.4 ? 1.9 : 1) * (this.wallBoost > 0 ? 1.8 : 1) * (this.allies.marrow && this.boss.active ? 0.4 : 1);
    if (this.wallBoost > 0) this.wallBoost -= DT;
    const gap = b.pos.x - this.wallX;
    if (this.inDialogue) v = gap < 11 ? 0 : v * 0.6;      // pressure never fully disappears, but chats can't be unfair
    if (this.boss.arbiter) v = 0;
    this.wallX += v * DT;
    if (!b.dead && this.wallX > b.pos.x - 0.6) { b.damage(0, this.wallX, true, 'unmaking'); this.events.push({ t: 'wallHit' }); }
  }
  get gap() { return this.boy.pos.x - this.wallX; }

  // ------------------------------------------------------------------ obstacles
  private stepGate() {
    if (!this.gateOpening || !this.gateBody || this.gateOpen >= 9) return;
    this.gateOpen = Math.min(9, this.gateOpen + DT * 2.4); this.gateBody.setPosition(new Vec2(this.def.gate.x, this.def.ground[1].pts[0][1] - 4.5 - this.gateOpen));
  }
  private stepShards() {
    const b = this.boy;
    for (const s of this.shards) {
      if (s.state === 'solid' && s.body) {
        const on = b.onGround && Math.abs(b.pos.x - s.x) < s.w / 2 + 0.15 && Math.abs(b.pos.y + 0.64 - s.y) < 0.35;
        if (on) { const still = Math.abs(b.vx) < 0.6; s.t += DT * (still ? 3.2 : 1); if (s.t > 0.35 && s.state === 'solid') s.state = 'crumbling'; } else if (s.t > 0 && s.state === 'solid') s.t = Math.max(0, s.t - DT * 0.5);
      }
      if (s.state === 'crumbling') { s.t += DT * 1.0; if (s.t > 1.0 && s.body) { this.pendingBreak.push(s); this.events.push({ t: 'shatter' }); s.state = 'gone'; } }
      if (s.state === 'gone') s.fall += DT;
    }
  }
  private stepBells() {
    const b = this.boy;
    for (const bl of this.bells) {
      const ph = (2 * Math.PI * this.time) / bl.period + bl.phase; bl.ang = bl.amp * Math.sin(ph);
      bl.px = bl.x + bl.len * Math.sin(bl.ang); bl.py = bl.y + bl.len * Math.cos(bl.ang);
      const sign = Math.sign(Math.cos(ph)); if (sign !== bl.lastSign && bl.lastSign !== 0 && Math.abs(b.pos.x - bl.x) < 26) { this.events.push({ t: 'chime' }); this.shake = Math.max(this.shake, 0.35); } bl.lastSign = sign;
      if (!b.dead && Math.hypot(b.pos.x - bl.px, b.pos.y - bl.py) < 1.15) b.damage(TUNE.dmg.bell, bl.px, false, 'bell');
    }
  }
  private stepWind(a: Actions) {
    const b = this.boy; let active = false;
    for (const w of this.def.winds) { const inZone = b.pos.x > w.x0 - 6 && b.pos.x < w.x1; const ph = this.time % w.period; const on = ph < w.period * w.duty; if (inZone && on) active = true;
      if (inZone && on && b.pos.x > w.x0 && !b.dead && b.dashT <= 0) { const anchored = a.down && b.onGround; if (!anchored) b.body.applyForceToCenter(new Vec2(-b.body.getMass() * 20, 0), true); } }
    if (active && !this.windActive) this.events.push({ t: 'wind' }); this.windActive = active;
  }
  private stepRubble() {
    const b = this.boy; const [z0, z1] = this.def.rubbleZone; const fighting = !this.flags.bridgeOpen && !this.marrow.failed && b.pos.x > z0 && b.pos.x < z1 + 14;
    if (fighting && this.flags.metMarrow && !this.inDialogue) { this.marrow.rubbleT -= DT; if (this.marrow.rubbleT <= 0) { this.marrow.rubbleT = 1.8; this.rubble.push({ x: clamp(b.pos.x + (Math.random() - 0.3) * 4, z0, z1 + 4), y: -4, vy: 0, tele: 0.9, done: false }); } }
    for (const r of this.rubble) { if (r.tele > 0) { r.tele -= DT; continue; } r.vy += 26 * DT; r.y += r.vy * DT; if (!b.dead && Math.abs(b.pos.x - r.x) < 0.8 && Math.abs(b.pos.y - r.y) < 1.1 && !r.done) { b.damage(TUNE.dmg.rubble, r.x, false, 'rubble'); r.done = true; }
      if (r.y > this.groundY(r.x) - 0.3 && !r.done) { r.done = true; this.events.push({ t: 'rubble' }); this.shake = Math.max(this.shake, 0.25); } }
    this.rubble = this.rubble.filter((r) => !(r.done && r.y > 14) && r.y < 30);
  }
  private stepBridge(a: Actions) {
    const d = this.def.bridge; const b = this.boy; const br = this.bridge;
    if (br.state === 'idle') {
      const atPlate = Math.abs(b.pos.x - d.plateX) < 2.4 && (b.onGround || Math.abs(b.vy) < 1.5);   // forgiving: a wobble or a hop does not drop the lever
      if (this.marrow.holding && atPlate && a.interactHeld && !b.dead) { br.hold += DT; if (br.hold >= 1.0) { br.state = 'extending'; br.t = 0; this.events.push({ t: 'bridge', state: 'extending' }); } } else br.hold = Math.max(0, br.hold - DT * 0.6);
    } else if (br.state === 'extending') { br.t += DT; br.frac = clamp(br.t / 1.6, 0, 1); if (br.frac >= 1) { br.state = 'open'; br.t = 0; this.flags.bridgeOpen = true; this.allies.marrow = this.marrow.trust >= 60; this.makeBridgeBody(); this.events.push({ t: 'bridge', state: 'open' }); } }
    else if (br.state === 'open') { br.frac = 1; }
  }

  // ------------------------------------------------------------------ pickups
  private stepPickups() {
    const b = this.boy; const p = b.pos;
    for (const e of this.echoes) if (!e.taken && Math.abs(p.x - e.x) < 1.1 && Math.abs(p.y - e.y) < 1.7 && !b.dead) { e.taken = true; const list = String(this.flags.echoes ?? '').split(',').filter(Boolean); list.push(e.id); this.flags.echoes = list.join(','); this.events.push({ t: 'echo', id: e.id }); }
    if (!b.hasBlade && !this.bladePicked && Math.abs(p.x - this.def.blade.x) < 1.2) { this.bladePicked = true; b.hasBlade = true; this.flags.hasBlade = true; this.events.push({ t: 'pickup', what: 'blade' }); }
    this.def.lanterns.forEach((l, i) => {
      if (Math.abs(l.x - p.x) < 2 && !b.dead) { if (i > this.lantern) this.lightLantern(i); else if (i === this.lantern && b.hp < b.maxHp) b.setHp(b.hp + DT * 60); }
    });
  }
  lightLantern(i: number) {
    this.lantern = i; this.lanternLit[i] = true; this.boy.setHp(this.boy.maxHp); this.events.push({ t: 'lantern', id: i });
    this.checkpointSnap = { lantern: i, killed: [...this.killed], hasBlade: this.boy.hasBlade, maxHp: this.boy.maxHp };
  }
  snapshot(): Snapshot { return this.checkpointSnap; }

  // ------------------------------------------------------------------ Puzzle 3: the Inverted Hourglass
  /** Cells alternate ground / raised. One parity of cells is lethal; the lethal parity flips every `period` seconds (the next lane flickers during the last `tele` seconds). Stand on the safe lane. */
  stepHourglass() {
    const d = this.def.hourglass; const b = this.boy; if (!d || b.dead) return; const H = this.hg; const x1 = d.x0 + d.cells * d.w;
    H.on = b.pos.x > d.x0 - 2 && b.pos.x < x1 + 1; if (!H.on) { if (b.pos.x < d.x0 - 2) { H.phase = 1; H.t = 0; H.warn = false; } return; }
    H.t += DT; H.warn = H.t > d.period - d.tele; if (H.t >= d.period) { H.t = 0; H.phase ^= 1; H.warn = false; this.events.push({ t: 'hgFlip', lethal: H.phase }); }
    const i = Math.floor((b.pos.x - d.x0) / d.w); if (i < 0 || i >= d.cells || !b.onGround) return;
    const surf = this.groundYAt(this.def, b.pos.x) - (i % 2 ? d.raise : 0);
    if (i % 2 === H.phase && Math.abs(b.pos.y + TUNE.boyH / 2 - surf) < 0.35) b.damage(30, d.x0 + (i + 0.5) * d.w, false, 'spikes');
  }

  // ------------------------------------------------------------------ Hollowed Stalkers
  private stepStalker(c: Stalker) {
    const b = this.boy; const p = c.body.getPosition(); const v = c.body.getLinearVelocity(); const bp = b.pos; c.t += DT; if (c.hitFlash > 0) c.hitFlash -= DT; if (c.lungeCd > 0) c.lungeCd -= DT;
    if (c.state === 'dying') { c.fade -= DT * 1.3; c.body.setLinearVelocity(new Vec2(v.x * 0.9, v.y)); if (c.fade <= 0) { this.world.destroyBody(c.body); this.stalkers = this.stalkers.filter((q) => q !== c); } return; }
    if (p.y > this.def.killY) { c.state = 'dying'; return; }
    if (this.inDialogue) { c.body.setLinearVelocity(new Vec2(0, v.y)); return; }   // enemies hold their breath while you talk
    const dist = Math.abs(bp.x - p.x); const sameLevel = Math.abs(bp.y - p.y) < 2.2; const behindWall = p.x < this.wallX;
    if (behindWall) { c.state = 'dying'; return; }
    if (c.stun > 0) { c.stun -= DT; c.body.setLinearVelocity(new Vec2(v.x * 0.8, v.y)); return; }
    let tx = 0;
    switch (c.state) {
      case 'patrol': if (p.x > c.home + c.range) c.dir = -1; else if (p.x < c.home - c.range) c.dir = 1; tx = c.dir * 1.2; if (!b.dead && sameLevel && dist < 14 && bp.x < p.x + 2) { c.state = 'alert'; c.t = 0; this.events.push({ t: 'growl', who: 'stalker' }); } break;
      case 'alert': c.dir = bp.x > p.x ? 1 : -1; if (c.t > 0.3) { c.state = 'chase'; c.t = 0; } break;
      case 'chase': c.dir = bp.x > p.x ? 1 : -1; tx = c.dir * 4.4; if (b.dead || dist > 22) { c.state = 'patrol'; break; } if (dist < 2.3 && c.lungeCd <= 0 && sameLevel) { c.state = 'windup'; c.t = 0; } break;
      case 'windup': tx = 0; if (c.t > 0.3) { c.state = 'lunge'; c.t = 0; c.lungeCd = 1.4; c.body.setLinearVelocity(new Vec2(c.dir * 9.5, -2.5)); } break;
      case 'lunge': tx = v.x; if (c.t > 0.38) { c.state = 'chase'; c.t = 0; } break;
      case 'stagger': if (c.t > 0.55) { c.state = 'chase'; c.t = 0; } break;
    }
    if (c.state !== 'lunge') c.body.applyForceToCenter(new Vec2(c.body.getMass() * clamp((tx - v.x) / DT, -60, 60), 0), true);
    c.phase += Math.abs(v.x) * DT * 1.7;
    if (!b.dead && (c.state === 'chase' || c.state === 'lunge' || c.state === 'windup')) {
      const ox = Math.abs(bp.x - p.x) < 0.22 + 0.22 + 0.2, oy = Math.abs(bp.y - p.y) < 0.64 + 0.62 - 0.1;
      if (ox && oy && c.state !== 'windup') { const parry = b.swingBox() !== null; if (!parry && b.damage(TUNE.dmg.stalker, p.x, false, 'stalker')) { c.state = 'stagger'; c.t = 0; } }
    }
    const sb = b.swingBox(); if (sb && !b.swingHit.has(c) && p.x + 0.3 > sb.x0 && p.x - 0.3 < sb.x1 && p.y + 0.62 > sb.y0 && p.y - 0.62 < sb.y1) { b.swingHit.add(c); this.hurt(c, b.swingDmg, bp.x, b.swingKb, b.atk === 'heavy' || b.atk === 'plunge' || b.slamT > 0); }
  }
  hurt(c: Stalker, dmg: number, fromX: number, kb = 6, crit = false) {
    this.events.push({ t: 'hit', who: 'stalker', x: c.body.getPosition().x, y: c.body.getPosition().y, amount: dmg, crit }); c.hitFlash = 0.15; const dir = c.body.getPosition().x < fromX ? -1 : 1; c.body.setLinearVelocity(new Vec2(dir * kb, -3)); c.state = 'stagger'; c.t = 0; c.hp -= dmg;
    if (c.hp <= 0) { c.state = 'dying'; this.killed.add(c.id); this.events.push({ t: 'kill', who: 'stalker', x: c.body.getPosition().x, y: c.body.getPosition().y }); }
  }

  // ------------------------------------------------------------------ the First Discard
  private stepBoss() {
    const B = this.boss; const b = this.boy; const d = this.def.boss;
    if (!B.started && !this.flags.bossStarted && b.pos.x > d.triggerX && !b.dead && !B.intro) { B.intro = true; this.events.push({ t: 'bossIntro' }); }
    if (!B.active) return;
    B.flash = Math.max(0, B.flash - DT);
    // allies change the fight: Vane shatters the shield, Sera slows the waves
    if (this.allies.vane && B.shield > 3) B.shield = Math.min(B.shield, 3);
    B.shield = Math.max(0, B.shield - DT);
    B.waveT -= DT; if (B.waveT <= 0 && !B.arbiter) { B.waveT = (this.allies.sera ? 3.8 : 2.4) + Math.random() * 0.6; this.waves.push({ x: d.x - 2, vx: this.allies.sera ? -6 : -8.5, w: 1.1, h: 0.9 }); this.events.push({ t: 'wave' }); }
    for (const w of this.waves) { w.x += w.vx * DT; if (!b.dead && Math.abs(b.pos.x - w.x) < w.w / 2 + 0.25 && b.pos.y + 0.64 > this.groundY(b.pos.x) - w.h) b.damage(TUNE.dmg.shock, w.x, false, 'erasure'); }
    this.waves = this.waves.filter((w) => w.x > this.wallX);
    // slash the Seal once the shield is down
    const sb = b.swingBox(); if (sb && B.shield <= 0 && !B.arbiter && !b.swingHit.has('seal') && sb.x1 > d.sealX - 1.8) { b.swingHit.add('seal'); B.seal--; B.flash = 0.4; this.shake = 0.7; this.flags.sealLeft = B.seal; this.events.push({ t: 'sealHit', left: B.seal }); if (B.seal <= 0) { B.arbiter = true; this.waves = []; this.events.push({ t: 'arbiter' }); } }
  }
  startBoss() { const B = this.boss; if (B.active) return; B.started = true; B.intro = false; B.active = true; this.flags.bossStarted = true; B.shield = B.shieldMax; B.waveT = 2.2; this.events.push({ t: 'bossStart' }); }
  private spawnRagdoll() {
    const b = this.boy; const p = b.pos; const v = b.body.getLinearVelocity(); this.deathPos = new Vec2(p.x, p.y); b.body.setActive(false); const w = this.world;
    const mk = (dx: number, dy: number, hw: number, hh: number, kind: 'head' | 'box', dens = 30) => { const body = w.createBody({ type: 'dynamic', position: new Vec2(p.x + dx, p.y + dy), angularDamping: 0.6, linearDamping: 0.15 });
      body.createFixture({ shape: kind === 'head' ? new planck.Circle(hw) : new planck.Box(hw, hh), density: dens, friction: 0.6, restitution: 0.1, filterCategoryBits: CAT.RAG, filterMaskBits: CAT.WORLD });
      body.setLinearVelocity(new Vec2(v.x + (Math.random() - 0.5) * 2, v.y - 1 - Math.random() * 2)); body.setAngularVelocity((Math.random() - 0.5) * 6); this.ragdoll.push({ body, w: hw, h: hh, kind }); return body; };
    const torso = mk(0, -0.1, 0.1, 0.22, 'box', 60); const head = mk(0, -0.46, 0.115, 0.115, 'head'); const armA = mk(0.02, -0.12, 0.03, 0.2, 'box'); const armB = mk(-0.02, -0.12, 0.03, 0.2, 'box');
    const legA = mk(0.04, 0.3, 0.035, 0.28, 'box'); const legB = mk(-0.04, 0.3, 0.035, 0.28, 'box');
    const j = (a: planck.Body, bb: planck.Body, ax: number, ay: number, bx: number, by: number, lo: number, hi: number) => w.createJoint(new planck.RevoluteJoint({ bodyA: a, bodyB: bb, localAnchorA: new Vec2(ax, ay), localAnchorB: new Vec2(bx, by), enableLimit: true, lowerAngle: lo, upperAngle: hi }));
    j(torso, head, 0, -0.22, 0, 0.12, -0.7, 0.7); j(torso, armA, 0.02, -0.18, 0, -0.18, -2.4, 2.4); j(torso, armB, -0.02, -0.18, 0, -0.18, -2.4, 2.4); j(torso, legA, 0.03, 0.22, 0, -0.26, -1.2, 1.2); j(torso, legB, -0.03, 0.22, 0, -0.26, -1.2, 1.2);
  }
  endGame() { this.ended = true; }
}
