import { planck, Vec2, DT, CAT, TUNE, clamp, SimEvent, AtkKind } from './core';
import type { Actions } from '../systems/input';

export interface Rope { id: number; segs: planck.Body[]; anchor: planck.Vec2; anchorBody: planck.Body; len: number }
export type BoyState = 'idle' | 'run' | 'air' | 'grab' | 'rope' | 'swing' | 'hurt' | 'dead' | 'throw' | 'dash' | 'crouch';

export class Boy {
  body: planck.Body;
  feet = 0; facing: 1 | -1 = 1; state: BoyState = 'idle';
  dmgScale = 1; hp = 100; maxHp = 100; invuln = 0; hurtT = 0; dead = false;
  coyote = 0; buffer = 0; swingT = 0; swingHit = new Set<unknown>(); throwT = 0;
  hasBlade = false; rocks = 0; dashT = 0; dashCd = 0; prevGrab = false; airDash = true; crouching = false; windPush = 0; invincible = 0; grabJoint: planck.Joint | null = null; grabbed: planck.Body | null = null;
  rope: Rope | null = null; ropeJoint: planck.Joint | null = null; ropeIdx = 0; ropeCd = 0; ropeLen = 0;
  walkPhase = 0; wasGround = false; lastVy = 0; stepT = 0; airT = 0; mat = 'dirt'; noise = 0; aimAngle = -0.6;
  stamina = TUNE.stamina.max; maxStamina = TUNE.stamina.max; stamDelay = 0; exhausted = false; sprinting = false; atk: AtkKind | null = null; atkTotal = 0; plunging = false; slamT = 0; noStamT = 0; assistRegen = 1;
  prevX = 0; prevY = 0;
  events: SimEvent[] = [];
  /** ropes to test attach against (set by Level) */
  ropes: Rope[] = [];

  constructor(public world: planck.World, x: number, y: number) {
    const { boyW: w, boyH: h } = TUNE; const hw = w / 2, hh = h / 2, c = 0.12;
    this.body = world.createBody({ type: 'dynamic', position: new Vec2(x, y), fixedRotation: true, bullet: false, linearDamping: 0 });
    this.body.createFixture({
      shape: new planck.Polygon([new Vec2(-hw + c, -hh), new Vec2(hw - c, -hh), new Vec2(hw, -hh + c), new Vec2(hw, hh - c), new Vec2(hw - c, hh), new Vec2(-hw + c, hh), new Vec2(-hw, hh - c), new Vec2(-hw, -hh + c)]),
      density: 90, friction: 0, restitution: 0, filterCategoryBits: CAT.BOY, filterMaskBits: CAT.WORLD | CAT.PROP | CAT.ENEMY, userData: { kind: 'boy' },
    });
    this.body.createFixture({ shape: new planck.Box(hw - 0.08, 0.07, new Vec2(0, hh + 0.02), 0), isSensor: true, filterCategoryBits: CAT.SENSOR, filterMaskBits: CAT.WORLD | CAT.PROP, userData: { kind: 'feet', owner: this } });
    this.body.setUserData(this);
  }

  /** Position blended between the last two fixed steps: keeps motion smooth on 120/144 Hz screens. */
  lerpPos(a: number) { const p = this.pos; return { x: this.prevX + (p.x - this.prevX) * a, y: this.prevY + (p.y - this.prevY) * a }; }
  get pos() { return this.body.getPosition(); }
  get onGround() { return this.feet > 0; }
  get vx() { return this.body.getLinearVelocity().x; }
  get vy() { return this.body.getLinearVelocity().y; }
  /** Shared stamina pool: attacks, dash and sprint all draw from it. Returns false (and tells the player) if there is not enough. */
  spend(cost: number): boolean {
    if (this.exhausted || this.stamina < cost * 0.6) { if (this.noStamT <= 0) { this.events.push({ t: 'noStamina' }); this.noStamT = 0.5; } return false; }
    this.stamina = Math.max(0, this.stamina - cost); this.stamDelay = TUNE.stamina.delay;
    if (this.stamina <= 0) { this.exhausted = true; this.events.push({ t: 'exhausted' }); }
    return true;
  }
  get swingDmg() { return this.atk ? TUNE.atk[this.atk].dmg : 1; }
  get swingKb() { return this.atk ? TUNE.atk[this.atk].kb : 6; }
  setHp(v: number) { this.hp = clamp(v, 0, this.maxHp); }

  damage(amount: number, fromX: number, lethal = false, cause = 'hurt') {
    if (this.dead) return false;
    if (!lethal && (this.invuln > 0 || this.dashT > 0)) return false;
    this.hp = lethal ? 0 : Math.max(0, this.hp - amount * this.dmgScale); this.invuln = TUNE.invuln; this.hurtT = 0.28;
    this.events.push({ t: 'hurt', amount: lethal ? 100 : amount });
    this.releaseGrab(); this.releaseRope(false);
    const dir = this.pos.x < fromX ? -1 : 1; const v = this.body.getLinearVelocity();
    this.body.setLinearVelocity(new Vec2(dir * 4.5, Math.min(v.y, -4)));
    if (this.hp <= 0) { this.dead = true; this.state = 'dead'; this.events.push({ t: 'die', cause }); }
    return true;
  }

  // ---- grab / rope helpers
  private tryGrab() {
    if (this.grabJoint || !this.onGround || this.rope) return;
    const p = this.pos; let best: planck.Body | null = null; let bd = 1e9;
    const lo = new Vec2(Math.min(p.x, p.x + this.facing * 1.0) - 0.1, p.y - 0.6), hi = new Vec2(Math.max(p.x, p.x + this.facing * 1.0) + 0.1, p.y + 0.62);
    this.world.queryAABB(new planck.AABB(lo, hi), (f) => {
      const b = f.getBody(); const ud = f.getUserData() as { kind?: string } | null;
      if (ud?.kind === 'crate' && b.isDynamic()) { const d = Math.abs(b.getPosition().x - p.x); if (d < bd) { bd = d; best = b; } }
      return true;
    });
    if (!best) return;
    const b = best as planck.Body; const anchor = new Vec2(p.x + this.facing * 0.3, p.y + 0.15);
    this.grabJoint = this.world.createJoint(new planck.WeldJoint({ bodyA: this.body, bodyB: b, localAnchorA: this.body.getLocalPoint(anchor), localAnchorB: b.getLocalPoint(anchor), frequencyHz: 0, dampingRatio: 0 }));
    this.grabbed = b; this.events.push({ t: 'grab' });
  }
  releaseGrab() { if (this.grabJoint) { this.world.destroyJoint(this.grabJoint); this.grabJoint = null; this.grabbed = null; } }

  private nearestSeg(r: Rope, hx: number, hy: number) {
    let bi = -1, bd = 0.85;
    r.segs.forEach((s, i) => { const q = s.getPosition(); const d = Math.hypot(q.x - hx, q.y - hy); if (d < bd) { bd = d; bi = i; } });
    return bi;
  }
  private attachRope(r: Rope, idx: number) {
    if (this.ropeJoint) this.world.destroyJoint(this.ropeJoint);
    const head = new Vec2(this.pos.x, this.pos.y - 0.5); const maxLength = Math.max(1.5, Vec2.distance(head, r.anchor));
    this.ropeJoint = this.world.createJoint(new planck.RopeJoint({ bodyA: r.anchorBody, bodyB: this.body, localAnchorA: new Vec2(0, 0), localAnchorB: new Vec2(0, -0.5), maxLength }));
    this.rope = r; this.ropeIdx = idx; this.ropeLen = maxLength;
  }
  releaseRope(boost: boolean) {
    if (!this.ropeJoint) return;
    const r = this.rope!; this.world.destroyJoint(this.ropeJoint); this.ropeJoint = null; this.rope = null; this.ropeCd = 0.45;
    // snap the decorative chain onto the line anchor->hand so it keeps swinging believably
    const head = new Vec2(this.pos.x, this.pos.y - 0.5); const v = this.body.getLinearVelocity(); const n = r.segs.length;
    r.segs.forEach((sg, i) => { const t = (i + 0.5) / n; sg.setPosition(new Vec2(r.anchor.x + (head.x - r.anchor.x) * t, r.anchor.y + (head.y - r.anchor.y) * t)); sg.setLinearVelocity(new Vec2(v.x * t, v.y * t)); sg.setAngle(Math.atan2(r.anchor.x - head.x, head.y - r.anchor.y)); });
    if (boost) { this.body.setLinearVelocity(new Vec2(v.x * 1.12, v.y - 3.2)); }
    this.body.setAngle(0);
  }

  /** One fixed step. a.* are the latched inputs for this step. */
  step(a: Actions, solids?: { rocks: () => planck.Body | null }) {
    const dt = DT; void solids; this.prevX = this.pos.x; this.prevY = this.pos.y;
    if (this.invuln > 0) this.invuln -= dt; if (this.hurtT > 0) this.hurtT -= dt; if (this.ropeCd > 0) this.ropeCd -= dt;
    if (this.noStamT > 0) this.noStamT -= dt;
    if (this.dead) return;
    const b = this.body; const m = b.getMass(); const v = b.getLinearVelocity();
    const ground = this.onGround;
    this.coyote = ground ? TUNE.coyote : Math.max(0, this.coyote - dt);
    this.buffer = a.jumpPressed ? TUNE.buffer : Math.max(0, this.buffer - dt);
    const locked = this.hurtT > 0;

    // landing / thud events
    if (ground && !this.wasGround) { this.events.push({ t: 'land', v: this.lastVy }); if (this.lastVy > 14) this.damage(TUNE.dmg.fall * Math.min(2, (this.lastVy - 12) / 6), this.pos.x, false); }
    this.wasGround = ground; this.lastVy = v.y;
    this.airT = ground ? 0 : this.airT + dt;

    // ---------------- rope mode
    if (this.rope) {
      const r = this.rope;
      if (a.hop || (a.jumpPressed && !a.up)) { this.releaseRope(true); this.state = 'air'; this.buffer = 0; return; }
      if (a.down && a.hop) { this.releaseRope(false); return; }
      b.applyForceToCenter(new Vec2(a.x * m * TUNE.pumpForce, 0), true); // pump
      if (a.x !== 0) this.facing = a.x > 0 ? 1 : -1;
      if ((a.up || a.down) && this.ropeJoint) { this.ropeLen = clamp(this.ropeLen + (a.up ? -2.4 : 2.4) * dt, 1.8, r.len - 0.5); (this.ropeJoint as planck.RopeJoint).setMaxLength(this.ropeLen); }
      this.state = 'rope'; return;
    }

    // ---------------- grab (push/pull crates)
    const wantGrab = a.grabHeld && ground && !locked;
    if (wantGrab && !this.grabJoint) this.tryGrab();
    if (!wantGrab && this.grabJoint) this.releaseGrab();
    if (this.grabJoint && this.grabbed) { const d = Math.abs(this.grabbed.getPosition().x - this.pos.x); if (d > 1.9 || !ground) this.releaseGrab(); }

    // ---------------- dash (blade-dash: brief i-frames, one air dash per jump)
    const dashEdge = a.grabHeld && !this.prevGrab; this.prevGrab = a.grabHeld;
    if (this.dashCd > 0) this.dashCd -= dt; if (ground) this.airDash = true;
    if (dashEdge && this.dashCd <= 0 && !locked && (ground || this.airDash) && this.dashT <= 0 && this.spend(TUNE.stamina.dash)) { this.dashT = TUNE.dashTime; this.dashCd = TUNE.dashCd; if (!ground) this.airDash = false; this.events.push({ t: 'dash' }); }
    if (this.dashT > 0) { this.dashT -= dt; b.setGravityScale(0); b.setLinearVelocity(new Vec2(this.facing * TUNE.dashSpeed, Math.min(0, v.y * 0.2))); this.state = 'dash'; if (this.dashT <= 0) b.setLinearVelocity(new Vec2(this.facing * TUNE.runSpeed, 0)); return; }
    this.crouching = a.down && ground;
    this.sprinting = !!a.sprintHeld && a.x !== 0 && !this.exhausted && this.stamina > 0 && !this.crouching && !this.grabJoint && !locked && this.slamT <= 0 && !this.plunging;
    if (this.sprinting) { this.stamina = Math.max(0, this.stamina - TUNE.stamina.sprintDrain * dt); this.stamDelay = TUNE.stamina.delay; if (this.stamina <= 0) { this.sprinting = false; this.exhausted = true; this.events.push({ t: 'exhausted' }); } }

    // ---------------- horizontal
    let target = locked ? v.x : a.x * TUNE.runSpeed * (this.grabJoint ? TUNE.grabSpeed : 1) * (this.swingT > 0 && ground && this.atk !== 'sprint' ? 0.6 : 1) * (this.crouching ? 0 : 1) * (this.sprinting ? TUNE.stamina.sprintMult : 1);
    if (this.throwT > 0 && ground) target *= 0.3;
    if (this.atk === 'sprint' && this.swingT > 0 && !locked) target = this.facing * TUNE.atk.sprint.lunge * Math.min(1, (this.swingT / this.atkTotal) * 1.7);   // the lunge slides, it does not stop dead
    const braking = Math.abs(target) < Math.abs(v.x) || target * v.x < 0; const acc = ground ? (braking ? TUNE.brake : TUNE.accelGround) : (braking ? TUNE.accelAir * 1.4 : TUNE.accelAir);
    if (target === 0 && Math.abs(v.x) < 0.3 && ground && !locked) b.setLinearVelocity(new Vec2(0, v.y));   // velocity dead zone: no creeping or jitter at rest
    const f = m * clamp((target - v.x) / DT, -acc, acc);
    b.applyForceToCenter(new Vec2(f, 0), true);
    // face the way you steer. Only the committed part of an attack (wind-up + active frames) locks the facing; recovery can already turn.
    const committed = !!this.atk && this.swingT > 0 && (this.plunging || this.atkTotal - this.swingT < TUNE.atk[this.atk].windup + TUNE.atk[this.atk].active);
    if (a.x !== 0 && !this.grabJoint && !locked && !committed) this.facing = a.x > 0 ? 1 : -1;
    else if (a.x === 0 && !this.grabJoint && !locked && !committed && Math.abs(v.x) > 1.2 && ground) this.facing = v.x > 0 ? 1 : -1;   // sliding to a stop keeps the direction of travel
    if (this.grabJoint && a.x !== 0) { /* keep facing toward the crate while dragging */ }

    // ---------------- jump (coyote + buffer, variable height, apex hang, snappy fall)
    if (this.buffer > 0 && this.coyote > 0 && !locked && !this.grabJoint) {
      b.setLinearVelocity(new Vec2(v.x, -TUNE.jump)); this.buffer = 0; this.coyote = 0; this.events.push({ t: 'jump' }); this.feet = 0;
    }
    const v2 = b.getLinearVelocity();
    if (a.jumpReleased && v2.y < -3) b.setLinearVelocity(new Vec2(v2.x, v2.y * TUNE.jumpCut));
    b.setGravityScale(v2.y > 0.5 ? TUNE.fallGravity : (a.jumpHeld && Math.abs(v2.y) < 1.8 ? TUNE.hangGravity : 1));
    b.setAngle(0); b.setAngularVelocity(0);

    // ---------------- rope auto attach (airborne, near a rope segment, not just released one)
    if (!ground && this.ropeCd <= 0 && !locked) {
      const hx = this.pos.x, hy = this.pos.y - 0.5;
      for (const r of this.ropes) { const i = this.nearestSeg(r, hx, hy); if (i > 0) { this.attachRope(r, i); this.events.push({ t: 'rope' }); this.state = 'rope'; return; } }
    }

    // ---------------- melee: light (tap), heavy (slow, 2 dmg), sprint-lunge (attack while sprinting), plunge (attack + down in the air)
    const canAtk = this.hasBlade && this.swingT <= 0 && !locked && !this.grabJoint && !this.plunging;
    if (canAtk && (a.attackPressed || a.heavyPressed)) {
      let kind: AtkKind = a.heavyPressed ? 'heavy' : this.sprinting ? 'sprint' : 'light';
      if (!ground && a.down && (a.attackPressed || a.heavyPressed)) kind = 'plunge';
      if (this.spend(TUNE.atk[kind].cost)) {
        this.atk = kind; this.swingHit.clear(); this.events.push({ t: 'swing', kind });
        if (kind === 'plunge') { this.plunging = true; this.swingT = 9; this.atkTotal = 9; }
        else { const d = TUNE.atk[kind]; this.atkTotal = d.windup + d.active + d.recover; this.swingT = this.atkTotal; if (kind === 'sprint') { this.sprinting = false; b.setLinearVelocity(new Vec2(this.facing * TUNE.atk.sprint.lunge, v.y)); } }
      }
    }
    if (this.plunging) {
      b.setGravityScale(1); const vv = b.getLinearVelocity(); b.setLinearVelocity(new Vec2(vv.x * 0.5, Math.max(vv.y, TUNE.atk.plunge.speed)));
      if (ground) { this.plunging = false; this.swingT = TUNE.atk.plunge.recover; this.atkTotal = this.swingT; this.slamT = 0.14; this.swingHit.clear(); this.events.push({ t: 'slam', x: this.pos.x, y: this.pos.y + TUNE.boyH / 2 }); }
    }
    if (this.slamT > 0) this.slamT -= dt;
    if (this.swingT > 0) { this.swingT -= dt; if (this.swingT <= 0) { this.atk = null; this.plunging = false; } }
    if (this.throwT > 0) this.throwT -= dt;

    // ---------------- stamina regen (waits a beat after spending; faster while crouched; adaptive help speeds it up)
    if (this.stamDelay > 0) this.stamDelay -= dt;
    else if (!this.sprinting && this.stamina < this.maxStamina) { this.stamina = Math.min(this.maxStamina, this.stamina + TUNE.stamina.regen * (this.crouching ? 1.35 : 1) * this.assistRegen * dt); }
    if (this.exhausted && this.stamina >= TUNE.stamina.resume) this.exhausted = false;

    // ---------------- footsteps & noise
    const speed = Math.abs(this.vx);
    if (ground && speed > 0.3) { this.walkPhase += speed * dt * 1.9; this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = 1.45; this.events.push({ t: 'step', mat: this.mat }); this.noise = Math.max(this.noise, speed > 3 ? 6 : 3); } }
    this.noise = Math.max(0, this.noise - dt * 8);
    this.state = locked ? 'hurt' : this.crouching ? 'crouch' : this.grabJoint ? 'grab' : !ground ? 'air' : this.throwT > 0 ? 'throw' : speed > 0.4 ? 'run' : 'idle';
    if (this.swingT > 0) this.state = ground ? this.state : 'air';
  }

  /** Active attack hitbox in world space, or null. Windup -> active -> recover; shape depends on the attack kind. */
  swingBox(): { x0: number; y0: number; x1: number; y1: number } | null {
    const p = this.pos;
    if (this.plunging) return { x0: p.x - 0.5, x1: p.x + 0.5, y0: p.y, y1: p.y + 1.1 };
    if (this.slamT > 0) return { x0: p.x - 1.8, x1: p.x + 1.8, y0: p.y - 0.3, y1: p.y + 0.8 };
    if (this.swingT <= 0 || !this.atk) return null;
    const d = TUNE.atk[this.atk]; const t = this.atkTotal - this.swingT;
    if (t < d.windup || t > d.windup + d.active) return null;
    const x1 = p.x + this.facing * d.reach;
    return { x0: Math.min(p.x, x1), x1: Math.max(p.x, x1), y0: p.y - d.h, y1: p.y + d.h };
  }
  swingProgress() { if (this.swingT <= 0 || this.plunging) return this.plunging ? 0.5 : -1; return (this.atkTotal - this.swingT) / this.atkTotal; }
  /** Attack currently telegraphing (windup) — used for the charge glow on the blade. */
  get winding() { if (!this.atk || this.swingT <= 0 || this.plunging) return false; return this.atkTotal - this.swingT < TUNE.atk[this.atk].windup; }
}
