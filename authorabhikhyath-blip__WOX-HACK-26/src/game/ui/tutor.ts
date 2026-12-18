// Contextual teaching: no tutorial screens. Each control is introduced at the moment of need (teach -> test -> combine),
// as a two-word label with device-matched keycaps; it disappears the moment the player does the thing, and never returns.
import type { Level } from '../sim/level';
import type { Controls } from '../systems/input';
import type { SimEvent } from '../sim/core';

interface Ctx { L: Level; c: Controls; t: number; runT: number; f: Flags }
interface Flags { moved: boolean; jumped: boolean; slashed: boolean; dashed: boolean; crouched: boolean; sprinted: boolean; heavy: boolean; plunged: boolean; talked: boolean; seenBells: number; seenShard: number }
interface Hint { id: string; show: (x: Ctx) => boolean; done: (x: Ctx) => boolean; html: (x: Ctx) => string; ms?: number }

const caps = (s: string) => s.split(' / ').map((k) => `<kbd>${k}</kbd>`).join('<span class="or">or</span>');
const move = (c: Controls) => (c.device === 'pad' ? caps('Left stick') : caps('A') + caps('D') + '<span class="or">or</span>' + caps('←') + caps('→'));

export class Tutor {
  el: HTMLElement; f: Flags = { moved: false, jumped: false, slashed: false, dashed: false, crouched: false, sprinted: false, heavy: false, plunged: false, talked: false, seenBells: 0, seenShard: 0 };
  learned = new Set<string>(); cur: string | null = null; curT = 0; private lastHtml = '';
  constructor(root: HTMLElement) { this.el = document.createElement('div'); this.el.id = 'hint'; root.appendChild(this.el); }
  reset() { this.learned.clear(); this.f = { moved: false, jumped: false, slashed: false, dashed: false, crouched: false, sprinted: false, heavy: false, plunged: false, talked: false, seenBells: 0, seenShard: 0 }; this.cur = null; this.set(null); }

  note(e: SimEvent) { if (e.t === 'jump') this.f.jumped = true; if (e.t === 'swing') this.f.slashed = true; if (e.t === 'dash') this.f.dashed = true; if (e.t === 'swing') { if (e.kind === 'heavy') this.f.heavy = true; if (e.kind === 'plunge') this.f.plunged = true; if (e.kind === 'sprint') this.f.sprinted = true; } }

  private HINTS: Hint[] = [
    { id: 'hourglass', show: (x) => !!x.L.def.hourglass && x.L.hg.on, done: (x) => x.L.boy.pos.x > 236, ms: 6500, html: () => 'Spikes rise in one lane. Stand in the other. When the next lane flickers, cross.' },
    { id: 'move', show: (x) => x.runT > 1.6 && !x.f.moved, done: (x) => x.f.moved, html: (x) => `Move &nbsp;${move(x.c)}` },
    { id: 'jump', show: (x) => x.L.boy.pos.x > 5.2 && x.L.boy.pos.x < 10 && !x.f.jumped, done: (x) => x.f.jumped, html: (x) => `Jump &nbsp;${caps(x.c.glyph('jump'))}<span class="sub"> hold to go higher</span>` },
    { id: 'shard', show: (x) => x.L.shards.some((s) => s.state === 'crumbling') && x.L.boy.pos.x < 36, done: (x) => x.L.boy.pos.x > 35, ms: 3800, html: () => 'Do not stop. The ground remembers.' },
    { id: 'blade', show: (x) => x.L.boy.hasBlade && !x.f.slashed, done: (x) => x.f.slashed, html: (x) => `Blade &nbsp;${caps(x.c.glyph('attack'))}<span class="sub"> slash what comes at you</span>` },
    { id: 'stalker', show: (x) => x.f.slashed && x.L.stalkers.some((s) => s.state === 'windup' || s.state === 'alert') && x.L.boy.pos.x < 90, done: (x) => x.L.stalkers.every((s) => s.state === 'dying') || x.L.boy.pos.x > 90, ms: 4200, html: () => 'A slash during its lunge turns the blow aside.' },
    { id: 'dash', show: (x) => x.L.boy.pos.x > 97 && x.L.boy.pos.x < 132 && !x.f.dashed, done: (x) => x.f.dashed, html: (x) => `Dash &nbsp;${caps(x.c.glyph('dash'))}<span class="sub"> nothing can hurt you mid-dash</span>` },
    { id: 'bells', show: (x) => x.L.bells.some((b) => Math.abs(b.x - x.L.boy.pos.x) < 14) && x.L.boy.pos.x > 100, done: (x) => x.L.boy.pos.x > 140, ms: 4000, html: () => 'Run after the chime.' },
    { id: 'wind', show: (x) => x.L.windActive && x.L.boy.pos.x > 134 && !x.f.crouched, done: (x) => x.f.crouched, html: (x) => `Crouch &nbsp;${caps(x.c.glyph('crouch'))}<span class="sub"> anchor yourself against the wind</span>` },
    { id: 'sprint', show: (x) => x.L.boy.pos.x > 12 && x.L.boy.pos.x < 17 && x.f.jumped && !x.f.sprinted, done: (x) => x.f.sprinted || x.L.boy.sprinting || x.L.boy.pos.x > 18, ms: 4200, html: (x) => `Sprint &nbsp;${caps(x.c.glyph('sprint'))}<span class="sub"> hold while moving. It drains stamina</span>` },
    { id: 'stamina', show: (x) => x.L.boy.stamina < 38 && x.L.boy.pos.x > 12, done: (x) => x.L.boy.stamina > 95, ms: 4800, html: () => 'Stamina is shared: sprint, attacks and dash. Rest a moment to refill it.' },
    { id: 'heavy', show: (x) => x.f.slashed && x.L.boy.pos.x > 44 && x.L.boy.pos.x < 118 && x.L.stalkers.some((s) => s.state !== 'dying' && Math.abs(s.body.getPosition().x - x.L.boy.pos.x) < 12) && !x.f.heavy, done: (x) => x.f.heavy || x.L.boy.pos.x > 118, ms: 5200, html: (x) => `Heavy &nbsp;${caps(x.c.glyph('heavy'))}<span class="sub"> slow, longer reach, two damage</span>` },
    { id: 'lunge', show: (x) => x.f.slashed && x.f.heavy && !x.f.sprinted && x.L.stalkers.some((s) => s.state === 'chase'), done: (x) => x.f.sprinted, ms: 5000, html: (x) => `Sprint, then attack &nbsp;${caps(x.c.glyph('sprint'))}<span class="sub"> lunges forward</span>` },
    { id: 'plunge', show: (x) => x.f.heavy && !x.f.plunged && !x.L.boy.onGround && x.L.boy.pos.x > 60, done: (x) => x.f.plunged, ms: 5000, html: (x) => `In the air: ${caps(x.c.glyph('crouch'))} + ${caps(x.c.glyph('attack'))}<span class="sub"> slam down on everything below</span>` },
    { id: 'speak', show: (x) => x.L.boy.pos.x > 74 && x.L.boy.pos.x < 90 && !x.f.talked, done: (x) => x.f.talked, html: (x) => `Speak &nbsp;${caps(x.c.glyph('talk'))}<span class="sub"> say anything. Type, pick a thought, or use your voice</span>` },
    { id: 'mask', show: (x) => x.L.boy.pos.x > 86 && x.L.boy.pos.x < 92 && !x.L.flags.gateOpen && x.f.talked, done: (x) => !!x.L.flags.gateOpen, ms: 5200, html: (x) => `One mask is true. Ask Vane, then touch it ${caps(x.c.glyph('interact'))}` },
    { id: 'lever', show: (x) => x.L.marrow.holding && !x.L.flags.bridgeOpen && Math.abs(x.L.boy.pos.x - x.L.def.bridge.plateX) < 2.6, done: (x) => !!x.L.flags.bridgeOpen, html: (x) => `Hold &nbsp;${caps(x.c.glyph('interact'))}<span class="sub"> on the lever while Marrow holds his</span>` },
    { id: 'trust', show: (x) => x.L.boy.pos.x > 168 && x.L.boy.pos.x < 177 && !x.L.flags.metMarrow, done: (x) => !!x.L.flags.metMarrow, ms: 5200, html: (x) => `He will not hold the lever for a stranger. Speak ${caps(x.c.glyph('talk'))}` },
    { id: 'seal', show: (x) => x.L.boss.active && !x.L.boss.arbiter && x.L.boss.seal === 3, done: (x) => x.L.boss.seal < 3, ms: 6000, html: (x) => `Jump the waves. When the shield falls, strike the Seal ${caps(x.c.glyph('attack'))}` },
  ];

  update(L: Level, c: Controls, t: number, runT: number, crouching: boolean, talked: boolean, active: boolean) {
    if (crouching && L.windActive) this.f.crouched = true; if (talked) this.f.talked = true; if (Math.abs(L.boy.vx) > 1) this.f.moved = true;
    if (!active || L.boy.dead) { this.set(null); return; }
    const x: Ctx = { L, c, t, runT, f: this.f };
    for (const h of this.HINTS) if (!this.learned.has(h.id) && h.done(x)) { this.learned.add(h.id); if (this.cur === h.id) this.cur = null; }
    if (this.cur) { const h = this.HINTS.find((q) => q.id === this.cur)!; if (this.learned.has(h.id) || (h.ms && t - this.curT > h.ms)) { this.learned.add(h.id); this.cur = null; } else { this.set(h.html(x)); return; } }
    const next = this.HINTS.find((h) => !this.learned.has(h.id) && h.show(x));
    if (next) { this.cur = next.id; this.curT = t; this.set(next.html(x)); } else this.set(null);
  }
  private set(html: string | null) { if (html === this.lastHtml) return; this.lastHtml = html ?? ''; if (html) { this.el.innerHTML = html; this.el.classList.add('show'); } else this.el.classList.remove('show'); }
}
