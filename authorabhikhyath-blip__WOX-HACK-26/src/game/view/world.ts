import { Application, Container, Graphics, Sprite, TilingSprite, NoiseFilter, ColorMatrixFilter, Text, Texture } from 'pixi.js';
import { buildBackdrop, Backdrop, makeGlow, makeVignette, makeBeam, rng } from './art';
import { drawFigure, drawEyes, NullG, type Skel } from './rig';
import { Skin } from './skin';
import { Fx, Spring } from './fx';
import { GodrayFilter } from 'pixi-filters/godray';
import { GlitchFilter } from 'pixi-filters/glitch';
import { ShockwaveFilter } from 'pixi-filters/shockwave';
import { ZoomBlurFilter } from 'pixi-filters/zoom-blur';
import type { SimEvent } from '../sim/core';
import type { Level } from '../sim/level';
import type { LevelDef } from '../levels/types';
import { settings } from '../settings';

export const VIEW_H = 13.5;           // metres visible vertically at zoom 1
const GREYS = [0x000000, 0x050505];

export interface Cam { x: number; y: number; zoom: number; shake: number }

/** Renders a Level (pure sim) as a Limbo-style monochrome scene. Owns all Pixi display objects. */
export class WorldView {
  root = new Container(); world = new Container(); stat = new Graphics(); dyn = new Graphics(); glowLayer = new Container(); beams = new Container();
  sky!: Sprite; far!: TilingSprite; mid!: TilingSprite; fogA!: TilingSprite; fogB!: TilingSprite; fg!: TilingSprite; hang!: TilingSprite; vignette!: Sprite;
  glow = makeGlow(); beamTex = makeBeam(); glows: Sprite[] = []; backdrop?: Backdrop; W = 0; H = 0; S = 1; t = 0; noise = new NoiseFilter({ noise: 0.25, seed: 1 }); grey = new ColorMatrixFilter();
  wallG = new Graphics(); god = new GodrayFilter({ angle: 28, gain: 0.38, lacunarity: 2.5, alpha: 0.26, parallel: true }); glitch = new GlitchFilter({ slices: 14, offset: 22, direction: 0, fillMode: 2, average: false }); shock = new ShockwaveFilter({ speed: 520, amplitude: 26, wavelength: 170, brightness: 1.15, radius: -1 }); zoomBlur = new ZoomBlurFilter({ strength: 0.12, innerRadius: 70, radius: -1 }); shockT = -1; zoomT = 0; glitchT = 0; curS = 1; zoomOn = false;
  alpha = 1; faceS = new Spring(1, 1400, 62); lastFace: 1 | -1 = 1; flashSpr!: Sprite; flashT = 14; flashV = 0; thunder?: () => void;
  nums = new Container(); numList: { t: Text; x: number; y: number; vy: number; life: number; max: number; big: boolean }[] = []; debugBoxes = false;
  skin = new Skin(); accent = 0xffffff; lightLevel = 1; fx = new Fx(); heroG = new Graphics(); squash = new Spring(0, 220, 14); speedS = new Spring(0, 90, 15); leanS = new Spring(0, 80, 12); crouchS = new Spring(0, 70, 13); slash = { t: 99, facing: 1 as 1 | -1, x: 0, y: 0, kind: 'light' }; trail: { x: number; y: number; f: 1 | -1; t: number }[] = []; wakeT = 0;

  constructor(public app: Application, public def: LevelDef) {
    this.root.addChild(this.world);
    this.world.addChild(this.stat, this.dyn, this.heroG, this.skin.root, this.wallG, this.glowLayer, this.nums);
    this.grey.matrix = [0.299, 0.587, 0.114, 0, 0, 0.299, 0.587, 0.114, 0, 0, 0.299, 0.587, 0.114, 0, 0, 0, 0, 0, 1, 0];
    this.buildStatic();
  }

  resize(W: number, H: number) {
    if (this.W === W && this.H === H && this.backdrop) return; this.W = W; this.H = H; this.S = H / VIEW_H;
    const st = this.app.stage; st.removeChildren(); this.backdrop?.far.destroy(true);
    const b = this.backdrop = buildBackdrop(W, H);
    this.sky = new Sprite(b.sky); this.sky.width = W; this.sky.height = H;
    this.far = new TilingSprite({ texture: b.far, width: W, height: H }); this.mid = new TilingSprite({ texture: b.mid, width: W, height: H });
    this.fogA = new TilingSprite({ texture: b.fog, width: W, height: H }); this.fogB = new TilingSprite({ texture: b.fog, width: W, height: H });
    this.fogA.alpha = 0.55; this.fogB.alpha = 0.7; this.fg = new TilingSprite({ texture: b.fg, width: W, height: H }); this.hang = new TilingSprite({ texture: b.hang, width: W, height: H });
    this.hang.alpha = 0.95; this.vignette = new Sprite(makeVignette(W, H)); this.vignette.width = W; this.vignette.height = H;
    this.beams.removeChildren(); for (let i = 0; i < 6; i++) { const s = new Sprite(this.beamTex); s.anchor.set(0.5, 0); s.blendMode = 'add'; s.alpha = 0.1; s.height = H * 1.25; s.width = W * (0.05 + (i % 3) * 0.03); s.skew.x = -0.35; this.beams.addChild(s); }
    this.flashSpr = new Sprite(Texture.WHITE); this.flashSpr.width = W; this.flashSpr.height = H; this.flashSpr.alpha = 0; this.flashSpr.blendMode = 'add';
    st.addChild(this.sky, this.far, this.mid, this.fogA, this.root, this.fogB, this.fg, this.hang, this.beams, this.flashSpr, this.vignette);
    this.applyFilters();
  }
  applyFilters() {
    this.accent = settings.accent ? 0xd21f1f : 0xffffff; const base = settings.accent ? [this.noise] : [this.noise, this.grey];
    this.app.stage.filters = settings.post && this.zoomOn ? [this.zoomBlur, ...base] : base;
    if (this.mid) this.mid.filters = settings.post ? [this.god] : null; this.wallG.filters = settings.post ? [this.glitch] : null; if (!settings.post) this.root.filters = null;
  }

  // ------------------------------------------------------------------ static scenery (built once per level definition)
  private buildStatic() {
    const g = this.stat; g.clear(); const r = rng(9); const def = this.def;
    for (const c of def.ground) {
      const pts = c.pts; const x0 = pts[0][0], x1 = pts[pts.length - 1][0]; const poly: number[] = [x0, 40];
      for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const n = Math.max(1, Math.floor(Math.abs(bx - ax) / 0.6)); for (let k = 0; k <= n; k++) { const tt = k / n; poly.push(ax + (bx - ax) * tt, ay + (by - ay) * tt + (k > 0 && k < n ? (r() - 0.5) * 0.12 : 0)); } }
      poly.push(x1, 40); g.poly(poly).fill(0x000000);
      // ragged cliff face at the chain ends: broken steps descending
      for (const [ex, dir] of [[x0, -1], [x1, 1]] as const) { if (Math.abs(ex) > 60 && ex < -20) continue; const top = pts[ex === x0 ? 0 : pts.length - 1][1]; const p2: number[] = [ex, top]; let cx = ex, cy = top; for (let k = 0; k < 9; k++) { cy += 0.9 + r() * 1.4; cx += dir * (r() * 1.2 - 0.2) * 0.6; p2.push(cx + dir * (0.3 + r() * 0.6), cy); } p2.push(ex + dir * 1.8, 40, ex, 40); g.poly(p2).fill(0x000000);
        for (let k = 0; k < 6; k++) { g.poly([ex + dir * (0.2 + r() * 1.4), top + 0.4 + r() * 6, ex + dir * (0.8 + r() * 1.5), top + 0.8 + r() * 6, ex + dir * (0.4 + r()), top + 1.2 + r() * 7]).fill(0x000000); } }
    }
    // zone props: crumbling rails, pillars, arches, rubble, giant gear frames, mask arch
    const gy = (x: number) => { for (const c of def.ground) if (x >= c.pts[0][0] && x <= c.pts[c.pts.length - 1][0]) return c.pts[0][1]; return -1; };
    for (let x = -18; x < 266; x += 5 + r() * 9) {
      const y = gy(x); if (y < 0) continue; const zone = x < 96 ? 0 : x < 200 ? 1 : 2; const pick = r();
      if (zone === 0) { if (pick < 0.5) { for (let k = 0; k < 4; k++) if (r() > 0.25) g.rect(x + k * 0.8, y - 1.1 - r() * 0.5, 0.12, 1.3).fill(0x000000); g.rect(x - 0.2, y - 1.15, 3.6, 0.1).fill(0x000000); } else this.pillar(g, x, y, 0.5 + r() * 0.5, 2.5 + r() * 4, r); }
      else if (zone === 1) { if (pick < 0.4) this.pillar(g, x, y, 0.7 + r() * 0.5, 3 + r() * 6, r); else if (pick < 0.7) this.gear(g, x, y - 2.6, 1.4 + r() * 1.2, r); else this.rubble(g, x, y, r); }
      else { if (pick < 0.5) this.pillar(g, x, y, 0.8, 4 + r() * 7, r); else this.rubble(g, x, y, r); }
    }
    // the Mirror Gate: mask panel (3 blank white masks) + door
    const gt = def.gate; const gY = def.ground[1].pts[0][1]; g.rect(gt.masks[0] - 1.1, gY - 7.6, gt.masks[2] - gt.masks[0] + 2.2, 7.6).fill(0x050505);
    g.poly([gt.masks[0] - 1.1, gY - 7.6, gt.masks[2] + 1.1, gY - 7.6, gt.masks[2] + 0.8, gY - 8.4, gt.masks[0] - 0.8, gY - 8.1]).fill(0x050505);
    // bridge stubs
    const br = def.bridge; g.rect(br.x0 - 1.2, gY - 0.05, 1.2, 0.35).fill(0x000000); g.rect(br.x1, gY - 0.05, 1.2, 0.35).fill(0x000000);
    // the great arch of shattered masks (monolith) near the Seal
    const sx = def.boss.sealX; g.rect(sx - 5.5, gY - 17, 1.4, 17).fill(0x000000); g.rect(sx + 3.5, gY - 17, 1.4, 17).fill(0x000000); g.poly([sx - 5.5, gY - 17, sx + 4.9, gY - 17, sx + 3.5, gY - 14.8, sx - 4.1, gY - 14.8]).fill(0x000000);
    for (let i = 0; i < 26; i++) { const a = r(); g.ellipse(sx - 4 + a * 8.6, gY - 16 + r() * 1.6, 0.22, 0.3).fill({ color: 0xcfcfcf, alpha: 0.35 + r() * 0.4 }); }
    // lantern chains (checkpoints) drawn each frame in dyn
  }
  private pillar(g: Graphics, x: number, y: number, w: number, h: number, r: () => number) { g.poly([x - w / 2, y, x - w / 2 + 0.05, y - h, x - w * 0.15, y - h - r() * 0.5, x + w * 0.2, y - h + r() * 0.4, x + w / 2, y - h * (0.6 + r() * 0.3), x + w / 2, y]).fill(0x000000); }
  private rubble(g: Graphics, x: number, y: number, r: () => number) { for (let k = 0; k < 6; k++) { const w = 0.3 + r() * 0.7; g.poly([x + k * 0.4 - w, y, x + k * 0.4 - w * 0.4, y - 0.3 - r() * 0.8, x + k * 0.4 + w * 0.5, y - 0.2 - r() * 0.7, x + k * 0.4 + w, y]).fill(0x000000); } }
  private gear(g: Graphics, x: number, y: number, rad: number, r: () => number) { g.rect(x - 0.06, y - 6, 0.12, 6).fill(0x000000); const n = 12; const pts: number[] = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2; const rr = i % 2 ? rad * 0.82 : rad * (1 + r() * 0.1); pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.poly(pts).fill(0x000000); g.circle(x, y, rad * 0.3).fill(0x3a3a3a); }

  private glowAt(i: number, x: number, y: number, size: number, alpha: number) {
    let s = this.glows[i]; if (!s) { s = new Sprite(this.glow); s.anchor.set(0.5); s.blendMode = 'add'; this.glowLayer.addChild(s); this.glows[i] = s; }
    s.visible = true; s.position.set(x, y); s.width = s.height = size; s.alpha = alpha;
  }

  /** Turn sim events into particles / squash impulses. */
  handle(e: SimEvent, L: Level) {
    const b = L.boy; const gx = b.pos.x, gy = b.pos.y + 0.64;
    switch (e.t) {
      case 'land': if (e.v > 2) { this.fx.dust(gx, gy, Math.min(10, 3 + Math.floor(e.v * 0.6)), 0, 1 + Math.min(1, e.v / 12)); this.squash.kick(Math.min(7, e.v * 0.55)); } break;
      case 'jump': this.fx.dust(gx, gy, 4, -b.facing * 0.4, 0.8); this.squash.kick(-3.2); break;
      case 'step': this.fx.dust(gx - b.facing * 0.15, gy, 1, -b.facing * 0.3, 0.5); break;
      case 'dash': this.zoomT = 0.2; this.fx.streak(gx, gy - 0.1, b.facing); this.fx.dust(gx, gy, 5, -b.facing, 1.2); this.squash.kick(-4); break;
      case 'hit': if (e.x !== undefined) { this.fx.sparks(e.x, e.y ?? gy - 0.6, b.facing, e.crit ? 16 : 10); if (e.amount) this.popNumber(e.x, (e.y ?? gy - 0.6) - 0.95, String(e.amount), { crit: e.crit }); } break;
      case 'slam': this.fx.ring(e.x, e.y - 0.1, 3.2); this.fx.ring(e.x, e.y - 0.1, 1.8); this.fx.dust(e.x, e.y, 16, 0, 2.2); this.squash.kick(7); break;
      case 'hgFlip': this.fx.ring(L.def.hourglass ? L.def.hourglass.x0 + 9.6 : 0, gy - 5, 4); break;
      case 'kill': if (e.x !== undefined) { this.fx.sparks(e.x, e.y ?? gy - 0.6, b.facing, 14); this.fx.ash(e.x, (e.y ?? gy) + 0.3, 14); } break;
      case 'die': this.fx.ash(b.pos.x, b.pos.y + 0.2, 34); this.fx.ring(b.pos.x, b.pos.y - 0.4, 2.6); break;
      case 'hurt': if (e.amount > 0 && e.amount < 100) this.popNumber(b.pos.x, b.pos.y - 1.15, String(Math.round(e.amount * b.dmgScale)), { hero: true }); this.squash.kick(5); this.fx.sparks(b.pos.x, b.pos.y - 0.3, -b.facing, 6); break;
      case 'lantern': { const ln = L.def.lanterns[L.lantern]; this.fx.ring(ln.x, L.def.ground[0].pts[0][1] - 3.2, 5); this.fx.ring(ln.x, L.def.ground[0].pts[0][1] - 3.2, 3); break; }
      case 'sealHit': this.shockT = 0; this.shockAt = { x: L.def.boss.sealX, y: L.def.ground[0].pts[0][1] - 4.5 }; this.fx.ring(L.def.boss.sealX, L.def.ground[0].pts[0][1] - 4.5, 6); this.fx.sparks(L.def.boss.sealX, L.def.ground[0].pts[0][1] - 2, -1, 18); break;
      case 'shatter': this.fx.dust(b.pos.x, gy + 0.2, 12, 0, 1.6); break;
      case 'swing': this.slash = { t: 0, facing: b.facing, x: 0, y: 0, kind: e.kind ?? 'light' }; if (e.kind === 'sprint') this.fx.streak(gx, gy - 0.1, b.facing); if (e.kind === 'heavy') this.squash.kick(-2); break;
      case 'echo': { const ec = L.echoes.find((q) => q.id === e.id); if (ec) { this.fx.ring(ec.x, ec.y, 3); this.fx.sparks(ec.x, ec.y, 1, 10); } break; }
      case 'pickup': this.fx.ring(b.pos.x, b.pos.y - 0.3, 2.4); break;
      case 'bridge': if (e.state === 'open') this.fx.dust(L.def.bridge.x1, gy, 14, 0, 1.5); break;
      case 'rubble': this.fx.dust(b.pos.x + (Math.random() - 0.5) * 3, gy, 8, 0, 1.4); break;
    }
  }
  /** Floating damage number (world space). Crits are bigger and punchier; damage to the hero is shown too, so the cost of a mistake is legible. */
  popNumber(x: number, y: number, text: string, opts: { crit?: boolean; hero?: boolean } = {}) {
    if (this.numList.length > 24) { const o = this.numList.shift()!; o.t.destroy(); }
    const big = !!opts.crit; const tx = new Text({ text, style: { fontFamily: 'Jost, Segoe UI, Arial', fontWeight: '700', fontSize: 64, fill: opts.hero ? 0xdddddd : 0xffffff, stroke: { color: 0x000000, width: 9 }, letterSpacing: 2 }, resolution: 2 });
    tx.anchor.set(0.5); tx.scale.set(big ? 0.0105 : 0.0072); tx.position.set(x, y); this.nums.addChild(tx);
    this.numList.push({ t: tx, x: x + (Math.random() - 0.5) * 0.3, y, vy: big ? -2.1 : -1.5, life: 0, max: big ? 1.0 : 0.8, big });
  }
  private updateNumbers(dt: number) {
    for (const n of this.numList) { n.life += dt; n.y += n.vy * dt; n.vy += 2.4 * dt; const k = n.life / n.max; n.t.position.set(n.x, n.y); n.t.alpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3); const pop = k < 0.15 ? 1 + (1 - k / 0.15) * 0.5 : 1; n.t.scale.set((n.big ? 0.0105 : 0.0072) * pop); }
    this.numList = this.numList.filter((n) => { if (n.life >= n.max) { n.t.destroy(); return false; } return true; });
  }
  heroState(b: Level['boy']): string { if (b.hurtT > 0) return 'hurt'; if (b.dashT > 0) return 'dash'; if (b.plunging || b.slamT > 0) return 'plunge'; if (b.swingProgress() >= 0) return b.atk === 'heavy' ? 'heavy' : b.atk === 'sprint' ? 'sprintSlash' : 'slash'; if (b.crouching) return 'crouch'; if (!b.onGround) return b.vy < 0 ? 'jump' : 'fall'; if (b.sprinting) return 'sprint'; return Math.abs(b.vx) > 0.4 ? 'run' : 'idle'; }
  async setSkin(id: string) { const ok = await this.skin.select(id); if (!ok && id !== 'procedural') await this.skin.select('procedural'); return ok; }
  shockAt = { x: 0, y: 0 };
  wake() { this.crouchS.x = 1.7; this.crouchS.v = 0; this.leanS.x = -0.5; this.wakeT = this.t + 1.6; }

  // ------------------------------------------------------------------ per-frame update
  update(L: Level, cam: Cam, dt: number, talking: string | null, hint: { wallGap: number }) {
    this.t += dt; const t = this.t; const W = this.W, H = this.H; const S = this.S * cam.zoom; const g = this.dyn; g.clear(); let gi = 0; this.glows.forEach((s) => (s.visible = false));
    const sx = Math.round((Math.random() - 0.5) * cam.shake * this.S * 0.3), sy = Math.round((Math.random() - 0.5) * cam.shake * this.S * 0.3);
    this.world.scale.set(S); this.world.position.set(Math.round(W / 2 - cam.x * S) + sx, Math.round(H / 2 - cam.y * S) + sy);
    this.curS = S; if (settings.post) {
      this.god.time += dt * 0.25;
      if (this.shockT >= 0) { this.shockT += dt; this.shock.time = this.shockT; this.shock.center = { x: this.world.x + this.shockAt.x * S, y: this.world.y + this.shockAt.y * S }; this.root.filters = [this.shock]; if (this.shockT > 1.1) { this.shockT = -1; this.root.filters = null; } }
      const zOn = this.zoomT > 0; if (zOn) { this.zoomT -= dt; this.zoomBlur.strength = 0.11 * Math.max(0, this.zoomT / 0.2); this.zoomBlur.center = { x: this.world.x + L.boy.pos.x * S, y: this.world.y + (L.boy.pos.y - 0.5) * S }; } if (zOn !== this.zoomOn) { this.zoomOn = zOn; this.applyFilters(); }
    }
    // parallax
    const px = cam.x * this.S; this.far.tilePosition.x = -px * 0.12; this.mid.tilePosition.x = -px * 0.3; this.fogA.tilePosition.x = -px * 0.45 + t * 6; this.fogB.tilePosition.x = -px * 1.15 - t * 12; this.fg.tilePosition.x = -px * 1.55; this.hang.tilePosition.x = -px * 1.3;
    this.far.tilePosition.y = this.mid.tilePosition.y = -(cam.y - 4) * this.S * 0.05; this.fogB.tilePosition.y = 0;
    this.beams.children.forEach((b, i) => { const s = b as Sprite; s.x = W * (0.15 + i * 0.16) + Math.sin(t * 0.15 + i) * W * 0.02 - px * 0.2 % W; s.alpha = (0.06 + 0.05 * Math.sin(t * 0.4 + i * 1.7)) * (settings.bloom ? 1 : 0.4) * this.lightLevel; });
    this.noise.noise = 0.03 + settings.grain * 0.17 + Math.max(0, 1 - hint.wallGap / 14) * 0.2; this.noise.seed = Math.random();
    this.vignette.alpha = 0.78 + Math.max(0, 1 - hint.wallGap / 12) * 0.22 + Math.sin(t * 1.1) * 0.02;
    const gy0 = this.def.ground[0].pts[0][1];

    // --- upward rain (slow motion, the Afterworld)
    const rr = rng(77); g.setStrokeStyle({ width: 0.025, color: 0xffffff, alpha: 0.28 });
    const rainN = 70 + (cam.x > 200 ? 45 : cam.x > 96 ? 20 : 0) + (hint.wallGap < 12 ? 25 : 0); for (let i = 0; i < rainN; i++) { const x = cam.x + (rr() - 0.5) * (VIEW_H * 1.9); const base = rr() * 30; const y = cam.y + 12 - ((t * (3 + rr() * 3) + base) % 26); const l = 0.35 + rr() * 0.5; g.moveTo(x, y).lineTo(x - 0.03, y - l).stroke(); }
    // --- fireflies: slow drifting motes of light (more of them where the world is still whole, fewer near the Unmaking)
    { const nF = Math.round(26 * Math.min(1, hint.wallGap / 30)); for (let i = 0; i < nF; i++) { const fx = cam.x - 18 + ((i * 13.7 + t * (0.5 + (i % 5) * 0.12)) % 36); const fy = gy0 - 0.8 - ((i * 7.3) % 5.5) + Math.sin(t * 0.8 + i) * 0.5; const fa = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.9)); g.circle(fx, fy, 0.2).fill({ color: 0xffffff, alpha: fa * 0.07 }); g.circle(fx, fy, 0.04).fill({ color: 0xffffff, alpha: fa }); } }
    // --- distant lightning: a rare double pulse that flashes the skyline (and rumbles), so the sky is never a static picture
    this.flashT -= dt; if (this.flashT <= 0 && settings.post) { this.flashV = 1; this.flashT = 16 + Math.random() * 24; this.thunder?.(); } this.flashV = Math.max(0, this.flashV - dt * 1.4); this.flashSpr.alpha = settings.post ? this.flashV * 0.22 * (0.55 + 0.45 * Math.sin(t * 55)) : 0;
    // --- lanterns (checkpoints): floating white lanterns on thin chains
    L.def.lanterns.forEach((ln, i) => { const lx = ln.x, ly = gy0 - 3.2 + Math.sin(t * 0.9 + i) * 0.12; const lit = L.lanternLit[i]; g.moveTo(lx, ly - 12).lineTo(lx, ly - 0.35).stroke({ width: 0.03, color: 0x000000 });
      g.poly([lx - 0.2, ly - 0.3, lx + 0.2, ly - 0.3, lx + 0.26, ly + 0.28, lx - 0.26, ly + 0.28]).fill(0x0a0a0a); g.rect(lx - 0.15, ly - 0.2, 0.3, 0.4).fill({ color: lit ? 0xffffff : 0x555555, alpha: lit ? 0.95 : 0.55 });
      this.glowAt(gi++, lx, ly, lit ? 9 + Math.sin(t * 5 + i) * 0.4 : 2.2, lit ? (i === L.lantern ? 0.85 : 0.5) : 0.25); });
    // --- Echoes: floating memory fragments (collectibles)
    for (const e of L.echoes) if (!e.taken) { const by = e.y + Math.sin(t * 1.8 + e.x) * 0.12; g.poly([e.x, by - 0.22, e.x + 0.13, by, e.x, by + 0.22, e.x - 0.13, by]).fill({ color: 0xffffff, alpha: 0.95 }); this.glowAt(gi++, e.x, by, 2.6, 0.5 + Math.sin(t * 3 + e.x) * 0.12); }
    // --- Unmaking (static wall): its own layer so a glitch shader can tear its edge
    const wg = this.wallG; wg.clear(); const wx = L.wallX; wg.rect(wx - 80, -30, 80, 70).fill(0x000000);
    const rs = rng(Math.floor(t * 14)); for (let i = 0; i < 80; i++) { const y = -8 + rs() * 22; const w = 0.2 + rs() * 2.8; wg.rect(wx + rs() * 3.4 - 0.2, y, w * (0.2 + rs()), 0.05 + rs() * 0.18).fill({ color: rs() > 0.5 ? 0xffffff : (settings.accent ? 0xd21f1f : 0x8a8a8a), alpha: 0.15 + rs() * 0.55 }); }
    for (let i = 0; i < 16; i++) wg.rect(wx - rs() * 2, -8 + rs() * 22, 0.25 + rs() * 1.5, 0.05).fill({ color: 0xffffff, alpha: 0.35 });
    if (settings.post) { this.glitchT -= dt; if (this.glitchT <= 0) { this.glitchT = 0.07; this.glitch.seed = Math.random(); this.glitch.offset = 8 + Math.max(0, 1 - hint.wallGap / 18) * 46; } }
    // --- shards (Memory Shards)
    for (const s of L.shards) { if (s.state === 'gone' && s.fall > 1.6) continue; const f = s.state === 'gone' ? s.fall : 0; const ox = s.state === 'crumbling' ? Math.sin(t * 60) * 0.04 : 0; const oy = s.state === 'gone' ? f * f * 8 : s.state === 'crumbling' ? Math.sin(t * 47) * 0.03 : 0; const al = s.state === 'gone' ? Math.max(0, 1 - f * 0.7) : 1;
      if (s.group === 'alt' && s.state === 'gone' && s.fall === 0 && !L.flags.marrowFail) continue; const x0 = s.x - s.w / 2 + ox, y0 = s.y + oy;
      g.poly([x0, y0, x0 + s.w * 0.3, y0 - 0.06, x0 + s.w, y0, x0 + s.w * 0.9, y0 + 0.42, x0 + s.w * 0.55, y0 + 0.55, x0 + s.w * 0.2, y0 + 0.38]).fill({ color: 0x000000, alpha: al });
      g.moveTo(x0 + s.w * 0.25, y0).lineTo(x0 + s.w * 0.4, y0 + 0.3).lineTo(x0 + s.w * 0.5, y0 + 0.12).stroke({ width: 0.025, color: 0x6a6a6a, alpha: 0.7 * al });
      g.moveTo(x0, y0).lineTo(x0 + s.w, y0).stroke({ width: 0.02, color: 0x777777, alpha: 0.5 * al }); }
    // --- bridge (puzzle 2)
    const br = L.def.bridge; const bY = gy0; const bf = L.bridge.state === 'open' || L.bridge.state === 'extending' ? L.bridge.frac : 0;
    if (bf > 0) { const bx1 = br.x0 + (br.x1 - br.x0 + 0.3) * bf; g.rect(br.x0, bY, bx1 - br.x0, 0.5).fill(0x000000); for (let x = br.x0; x < bx1; x += 0.9) g.moveTo(x, bY + 0.02).lineTo(x, bY + 0.45).stroke({ width: 0.03, color: 0x555555, alpha: 0.5 }); g.moveTo(br.x0, bY - 1).lineTo(bx1, bY - 1).stroke({ width: 0.05, color: 0x000000 }); }
    if (L.bridge.state === 'collapsed') { g.moveTo(br.x0, bY).lineTo(br.x0 + 0.6, bY + 9).stroke({ width: 0.06, color: 0x000000 }); g.moveTo(br.x1, bY).lineTo(br.x1 - 0.6, bY + 11).stroke({ width: 0.06, color: 0x000000 }); }
    // pressure plates / levers
    for (const [px2, on] of [[br.plateX, L.marrow.holding], [br.marrowX - 1.4, L.marrow.holding]] as const) { g.rect(px2 - 0.6, bY - 0.12, 1.2, 0.12).fill(0x000000); g.rect(px2 - 0.45, bY - 0.18, 0.9, 0.06).fill({ color: on ? this.accent : 0xcfcfcf, alpha: on ? 0.95 : 0.55 }); if (!L.flags.bridgeOpen) this.glowAt(gi++, px2, bY - 0.3, on ? 4 : 2, on ? 0.7 : 0.3); }
    if (L.bridge.hold > 0 && L.bridge.state === 'idle') { const hf = Math.min(1, L.bridge.hold / 1.0); g.rect(br.plateX - 0.8, bY - 0.62, 1.6, 0.12).fill({ color: 0x000000, alpha: 0.7 }); g.rect(br.plateX - 0.76, bY - 0.58, 1.52 * hf, 0.04).fill(0xffffff); }
    // --- masks of the Mirror Gate
    const gt = L.def.gate; const gY = L.def.ground[1].pts[0][1]; const fade = L.flags.gateOpen ? 0.25 : 1;
    gt.masks.forEach((mx, i) => { g.ellipse(mx, gY - 3.6, 0.52, 0.72).fill({ color: 0xe6e6e6, alpha: fade }); g.ellipse(mx - 0.17, gY - 3.7, 0.09, 0.04).fill({ color: 0x000000, alpha: 0.7 * fade }); g.ellipse(mx + 0.17, gY - 3.7, 0.09, 0.04).fill({ color: 0x000000, alpha: 0.7 * fade }); if (!L.flags.gateOpen && Math.abs(L.boy.pos.x - mx) < 0.9) this.glowAt(gi++, mx, gY - 3.6, 3.2, 0.5); void i; });
    if (L.gateBody) { const gp = L.gateBody.getPosition(); g.rect(gp.x - 0.6, gp.y - 4.6, 1.2, 9.2).fill(0x000000); g.rect(gp.x - 0.35, gp.y - 4.2, 0.7, 8.4).fill({ color: 0x151515, alpha: 1 }); }
    // --- bells (pendulum): iron bell on a chain with crown loop, flared lip, clapper and a faint rim light
    for (const b of L.bells) { const a = b.ang; const ca = Math.cos(a), sa = Math.sin(a); const tr = (x: number, y: number): [number, number] => [b.px + x * ca - y * sa, b.py + x * sa + y * ca];
      g.moveTo(b.x, b.y - 14).lineTo(b.x, b.y).stroke({ width: 0.06, color: 0x000000 }); g.circle(b.x, b.y, 0.18).fill(0x000000);
      const crown = tr(0, -1.06); g.moveTo(b.x, b.y).lineTo(crown[0], crown[1]).stroke({ width: 0.07, color: 0x000000 });
      const R: [number, number][] = [[0.14, -1.0], [0.3, -0.88], [0.42, -0.55], [0.5, -0.15], [0.62, 0.3], [0.86, 0.72], [1.02, 0.96], [1.12, 1.07]];
      const pts = [...R.map(([x, y]) => tr(x, y)), ...R.slice().reverse().map(([x, y]) => tr(-x, y))].flatMap((p) => p); g.poly(pts).fill(0x000000);
      const c1 = tr(0, 1.22); g.circle(c1[0], c1[1], 0.15).fill(0x000000); const h0 = tr(-0.4, -0.5), h1 = tr(-0.62, 0.55), h2 = tr(-0.95, 0.98); g.moveTo(h0[0], h0[1]).lineTo(h1[0], h1[1]).lineTo(h2[0], h2[1]).stroke({ width: 0.035, color: 0x8a8a8a, alpha: 0.6 }); }
    // --- wind streaks
    if (L.windActive) { const w = L.def.winds[0]; const r2 = rng(5); for (let i = 0; i < 40; i++) { const x = ((r2() * 40 - t * (22 + r2() * 12)) % 40 + 40) % 40 + cam.x - 20; const y = gy0 - 0.4 - r2() * 8; g.moveTo(x, y).lineTo(x + 1.4 + r2() * 1.6, y + 0.03).stroke({ width: 0.03, color: 0xffffff, alpha: 0.3 + r2() * 0.3 }); } void w; }
    // --- rubble
    for (const r of L.rubble) { const gyr = L.groundY(r.x); if (r.tele > 0) { g.moveTo(r.x - 0.7, gyr - 0.05).lineTo(r.x + 0.7, gyr - 0.05).stroke({ width: 0.07, color: 0xffffff, alpha: 0.5 + Math.sin(t * 30) * 0.3 }); } else if (r.y < gyr) g.poly([r.x - 0.35, r.y - 0.4, r.x + 0.3, r.y - 0.45, r.x + 0.4, r.y + 0.3, r.x - 0.1, r.y + 0.45, r.x - 0.4, r.y + 0.1]).fill(0x000000); }
    // --- stalkers
    for (const c of L.stalkers) { const p = c.body.getPosition(); const v = c.body.getLinearVelocity(); const al = c.state === 'dying' ? c.fade : 1;
      drawFigure(g, { x: p.x, y: p.y + 0.62, facing: c.dir, speed: Math.min(1, Math.abs(v.x) / 3), phase: c.phase * 3, air: Math.abs(v.y) > 1 ? v.y : undefined, hunch: 1, lean: c.state === 'lunge' ? 0.7 : c.state === 'windup' ? 0.5 : 0, crouch: c.state === 'windup' ? 1 : 0, swing: c.state === 'lunge' ? 0.45 : undefined, t, color: c.hitFlash > 0 ? 0x888888 : 0x000000, alpha: al, long: 1 }); }
    // --- NPCs
    const talkingId = talking; const bx = L.boy.pos.x;
    for (const n of L.def.npcs) { const ny = gy0; const near = Math.abs(bx - n.x) < n.talkRange; const faceR: 1 | -1 = bx > n.x ? 1 : -1; const tk = talkingId === n.id;
      if (this.skin.mode !== 'procedural' && this.skin.npc(n.id, this.world, n.x, ny, faceR, t)) { if (n.id !== 'discard') this.glowAt(gi++, n.x + faceR * 0.05, ny - 1.25, 0.9, 0.5); continue; }
      if (n.id === 'vane' && !L.flags.gateOpen || n.id === 'vane') { const o = drawFigure(g, { x: n.x, y: ny, facing: faceR, t, lean: Math.sin(t * 0.7) * 0.04, hunch: 0.8 + Math.sin(t * 0.5) * 0.1, oneArm: true, cloak: 0.9, hood: 0.8, talk: tk, stab: false, blade: false, color: 0x000000 }); drawEyes(g, o.head, faceR, 1, 0.8); this.glowAt(gi++, o.head.x, o.head.y, 0.9, 0.6); g.moveTo(n.x + 0.2, ny - 0.5).lineTo(n.x + 0.7, ny - 0.15).stroke({ width: 0.03, color: 0x888888, alpha: 0.8 }); }
      else if (n.id === 'marrow') { const holding = L.marrow.holding && !L.flags.bridgeOpen; const jit = L.marrow.failed ? 0 : (Math.sin(t * 23) + Math.sin(t * 31)) * 0.012; const o = drawFigure(g, { x: n.x + jit, y: ny, facing: -1, t, lean: jit * 2, hunch: 1, scale: 0.92, hood: 0.7, cloak: 0.6, hold: holding, speed: L.marrow.failed ? 0 : 0, talk: tk, color: 0x000000 }); if (!L.marrow.failed) { drawEyes(g, o.head, -1, 0.92, 0.9); this.glowAt(gi++, o.head.x, o.head.y, 0.8, 0.6 + Math.sin(t * 12) * 0.2); } }
      else if (n.id === 'sera') { const o = drawFigure(g, { x: n.x, y: ny, facing: faceR, t, scale: 1.05, cloak: 1.2, hood: 0, blindfold: true, talk: tk || Math.floor(t / 2.6) % 2 === 0, color: 0x000000 }); void o; const rr3 = rng(31); for (let i = 0; i < 9; i++) { const rx = n.x - 3.2 + i * 0.8; g.moveTo(rx, ny - 0.04).lineTo(rx + 0.25, ny - 0.04 - rr3() * 0.12).lineTo(rx + 0.5, ny - 0.04).stroke({ width: 0.04, color: this.accent, alpha: 0.5 + Math.sin(t * 2 + i) * 0.25 }); } this.glowAt(gi++, n.x - 1.2, ny - 0.1, 5, 0.25); }
      else if (n.id === 'discard') { this.drawDiscard(g, L, n.x, ny, t, gi); gi += 0; }
      void near; }
    // --- boss waves & seal
    const bs = L.def.boss; const sealOn = L.boss.seal > 0; const ssy = gy0; const flash = L.boss.flash;
    if (sealOn || L.boss.flash > 0) { const hh = 9; g.poly([bs.sealX, ssy - hh, bs.sealX + 0.45, ssy - hh * 0.55, bs.sealX + 0.1, ssy - hh * 0.25, bs.sealX + 0.5, ssy, bs.sealX - 0.4, ssy, bs.sealX - 0.05, ssy - hh * 0.35, bs.sealX - 0.5, ssy - hh * 0.6]).fill({ color: flash > 0 ? 0xffffff : this.accent, alpha: 0.95 }); this.glowAt(gi++, bs.sealX, ssy - 4.5, 14, 0.75 + flash);
      if (L.boss.active && L.boss.shield > 0) { g.circle(bs.sealX, ssy - 4.5, 3.4 + Math.sin(t * 4) * 0.1).fill({ color: 0xffffff, alpha: 0.08 }); g.circle(bs.sealX, ssy - 4.5, 3.4).stroke({ width: 0.05, color: 0xffffff, alpha: 0.6 }); } }
    for (const w of L.waves) { g.poly([w.x - 0.55, gy0, w.x - 0.1, gy0 - w.h * 1.6, w.x + 0.3, gy0 - w.h, w.x + 0.55, gy0]).fill({ color: 0xffffff, alpha: 0.85 }); this.glowAt(gi++, w.x, gy0 - 0.5, 3.4, 0.5); }
    // --- hero (or ragdoll). The hero lives in its own Graphics so squash & stretch can deform the whole silhouette.
    const b = L.boy; const bp = b.dead ? b.pos : (b.prevX === 0 && b.prevY === 0 ? b.pos : b.lerpPos(Math.max(0, Math.min(1, this.alpha)))); const hg = this.heroG; hg.clear(); this.skin.root.visible = false;
    this.fx.update(dt); const sq = this.squash.step(0, dt); this.faceS.step(b.facing, dt); if (b.facing !== this.lastFace) { this.lastFace = b.facing; if (b.onGround && Math.abs(b.vx) > 1) { this.squash.kick(2.2); this.fx.dust(bp.x, bp.y + 0.64, 3, -b.facing * 0.6, 0.7); } }
    if (!b.dead) {
      const blink = b.invuln > 0 && Math.floor(t * 18) % 2 === 0 && b.hurtT <= 0;
      const spd = this.speedS.step(Math.min(1, Math.abs(b.vx) / 4.3), dt); const lean = this.leanS.step(b.dashT > 0 ? 0.5 : b.vx / 4.3 * 0.12, dt); const crouch = this.crouchS.step(b.crouching ? 1 : 0, dt);
      const sy = Math.max(0.7, Math.min(1.3, 1 - sq * 0.06)); const sx = Math.max(0.8, Math.min(1.25, 1 + sq * 0.04));
      hg.position.set(bp.x, bp.y + 0.64); hg.scale.set(sx, sy);
      if (!blink) {
        const pose = { x: 0, y: 0, facing: b.facing, speed: spd, phase: b.walkPhase * 4, air: b.onGround ? undefined : b.vy, swing: b.swingProgress() >= 0 ? b.swingProgress() * 0.9 : undefined, dash: b.dashT > 0, hurt: b.hurtT > 0, crouch, lean, stab: b.crouching && L.windActive, hold: talking === null && L.bridge.hold > 0, blade: b.hasBlade, t, color: 0x000000 };
        let skinned = false; let o: ReturnType<typeof drawFigure>;
        if (this.skin.mode !== 'procedural') { const skel: Skel = { hip: { x: 0, y: 0 }, sh: { x: 0, y: 0 }, head: { x: 0, y: 0 }, legs: [], arms: [], blade: null, headR: 0.115 }; o = drawFigure(NullG, { ...pose, skel }); skinned = this.skin.drawHero(skel, { facing: this.skin.mode === 'frames' ? 1 : b.facing, state: this.heroState(b), t, speed: spd, armed: b.hasBlade, progress: b.swingProgress(), phase: b.walkPhase }); }
        else o = null as never;
        if (!skinned) o = drawFigure(hg, pose); else { this.skin.root.visible = true; this.skin.root.position.set(Math.round(bp.x * this.curS) / this.curS, Math.round((bp.y + 0.64) * this.curS) / this.curS); { const fs = this.skin.mode === 'frames' ? Math.max(-1, Math.min(1, this.faceS.x)) : 1; const breathe = b.onGround && Math.abs(b.vx) < 0.3 ? 1 + Math.sin(t * 2.2) * 0.012 : 1; this.skin.root.scale.set(sx * fs, sy * breathe); this.skin.root.rotation = lean * 0.9 + (b.state === 'run' ? Math.sin(b.walkPhase * 4) * 0.018 : 0); } }
        const wx = (lx: number, ly: number) => ({ x: bp.x + lx * sx, y: bp.y + 0.64 + ly * sy });
        const hd = wx(o.head.x, o.head.y); if (b.winding) this.glowAt(gi++, hd.x, hd.y + 0.25, 1.3 + b.swingProgress() * 4, 0.5); if (!skinned) drawEyes(hg, o.head, b.facing, 1, 1); if (!skinned || this.skin.eyes) this.glowAt(gi++, hd.x + b.facing * 0.04, hd.y, skinned ? 0.9 : 1.1, skinned ? 0.55 : 0.9);
        // the ribbon on his wrist (white in strict B&W mode, red with the accent toggle) with follow-through
        if (o.hand) { let rx = o.hand.x, ry = o.hand.y; for (let i = 1; i <= 5; i++) { const nx = rx - b.facing * 0.1 - b.vx * 0.016 + Math.sin(t * 9 + i) * 0.025, ny2 = ry + 0.05 + i * 0.012 + Math.cos(t * 7 + i) * 0.025 - Math.max(0, -b.vy) * 0.004; hg.moveTo(rx, ry).lineTo(nx, ny2).stroke({ width: 0.045, color: this.accent, alpha: 0.95 }); rx = nx; ry = ny2; } const hw = wx(o.hand.x, o.hand.y); this.glowAt(gi++, hw.x, hw.y, 0.5, 0.5); }
        // dash afterimages
        if (b.dashT > 0) { this.trail.push({ x: bp.x, y: bp.y + 0.64, f: b.facing, t }); }
      }
    } else { for (const rp of L.ragdoll) { const q = rp.body.getPosition(); const a = rp.body.getAngle(); if (rp.kind === 'head') g.circle(q.x, q.y, rp.w).fill(0x000000); else { const c = Math.cos(a), s = Math.sin(a); const pts = [[-rp.w, -rp.h], [rp.w, -rp.h], [rp.w, rp.h], [-rp.w, rp.h]].flatMap(([x, y]) => [q.x + x * c - y * s, q.y + x * s + y * c]); g.poly(pts).fill(0x000000); } }
      const h = L.ragdoll[1]; if (h) { const q = h.body.getPosition(); this.glowAt(gi++, q.x, q.y, 0.9, Math.max(0, 0.9 - L.deadTimer * 0.7)); } }
    this.trail = this.trail.filter((p) => t - p.t < 0.22).slice(-7); for (const p of this.trail) { const al = 0.28 * (1 - (t - p.t) / 0.22); drawFigure(g, { x: p.x, y: p.y, facing: p.f, dash: true, lean: 0.5, t, color: 0x000000, alpha: al }); }
    // blade slash: a bright crescent that outlives the recovery (follow-through) so control returns fast but the swing still reads
    this.slash.t += dt; if (this.slash.t < 0.5 && !b.dead) { const k = this.slash.t; const hv = this.slash.kind === 'heavy', sp = this.slash.kind === 'sprint', pl = this.slash.kind === 'plunge'; const sweep = Math.min(1, k / (hv ? 0.3 : 0.2)); const al = (hv ? 0.85 : 0.6) * (1 - k / 0.5); const f = this.slash.facing; const cx = bp.x, cy = bp.y - 0.25; const a0 = hv ? -2.5 : -2.0, a1 = a0 + (hv ? 3.9 : 2.9) * sweep; const pts: number[] = []; const r1 = hv ? 1.2 : 0.95, r2 = hv ? 2.3 : sp ? 2.2 : 1.55;
      if (sp) { for (let i = 0; i < 4; i++) { const yy = cy - 0.35 + i * 0.28; g.moveTo(cx - f * 0.2, yy).lineTo(cx + f * (1.2 + 1.2 * sweep), yy).stroke({ width: 0.05, color: 0xffffff, alpha: al }); } } else if (!pl) {
      for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * (i / 10); pts.push(cx + Math.cos(a) * r2 * f, cy + Math.sin(a) * r2); } for (let i = 10; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / 10) * 0.88; pts.push(cx + Math.cos(a) * r1 * f, cy + Math.sin(a) * r1); } g.poly(pts).fill({ color: 0xffffff, alpha: al }); } }
    this.updateNumbers(dt);
    // --- enemy health bars (only once an enemy is engaged or hurt, so a calm scene stays clean)
    for (const c of L.stalkers) { if (c.state === 'dying') continue; const engaged = c.hp < c.maxHp || c.state === 'chase' || c.state === 'windup' || c.state === 'lunge'; if (!engaged) continue; const p = c.body.getPosition(); const w = 0.95, h = 0.09, x0 = p.x - w / 2, y0 = p.y - 1.12;
      g.rect(x0 - 0.03, y0 - 0.03, w + 0.06, h + 0.06).fill({ color: 0x000000, alpha: 0.7 }); g.rect(x0, y0, w * Math.max(0, c.hp / c.maxHp), h).fill({ color: c.hitFlash > 0 ? 0xffffff : 0xdcdcdc, alpha: 0.95 });
      for (let i = 1; i < c.maxHp; i++) g.rect(x0 + (w * i) / c.maxHp - 0.01, y0, 0.02, h).fill(0x000000); if (c.state === 'windup') g.circle(p.x, y0 - 0.2, 0.07).fill({ color: 0xffffff, alpha: 0.5 + Math.sin(t * 40) * 0.5 }); }
    // --- boss bars: shield over the Seal, three pips for the Seal itself
    if (L.boss.active && !L.boss.arbiter) { const sx2 = L.def.boss.sealX, by = gy0 - 10.2, w = 4.4; g.rect(sx2 - w / 2 - 0.04, by - 0.04, w + 0.08, 0.2).fill({ color: 0x000000, alpha: 0.75 }); g.rect(sx2 - w / 2, by, w * Math.max(0, L.boss.shield / L.boss.shieldMax), 0.12).fill({ color: 0xffffff, alpha: 0.9 });
      for (let i = 0; i < 3; i++) g.circle(sx2 - 0.5 + i * 0.5, by + 0.5, 0.11).fill({ color: i < L.boss.seal ? 0xffffff : 0x333333, alpha: 0.95 }); }
    // --- Puzzle 3: the Inverted Hourglass (two lanes; the lethal lane flips, the next one flickers first)
    const hd = L.def.hourglass; if (hd) { const H = L.hg; const gyh = L.def.ground[2].pts[0][1]; const cxh = hd.x0 + (hd.cells * hd.w) / 2;
      for (let i = 0; i < hd.cells; i++) { const x0 = hd.x0 + i * hd.w; const raised = i % 2 === 1; const top = gyh - (raised ? hd.raise : 0); const lethal = i % 2 === H.phase; const warn = H.warn && !lethal;
        if (raised) { g.rect(x0, top, hd.w, hd.raise + 0.2).fill(0x000000); g.moveTo(x0, top).lineTo(x0 + hd.w, top).stroke({ width: 0.03, color: 0x8a8a8a, alpha: 0.6 }); }
        if (lethal || warn) { const k = lethal ? 1 : (Math.sin(t * 34) > 0 ? 0.55 : 0.15); const n = Math.floor(hd.w / 0.42); for (let j = 0; j < n; j++) { const sx3 = x0 + 0.12 + j * (hd.w - 0.24) / n; g.poly([sx3, top, sx3 + 0.17, top - 0.62 * k, sx3 + 0.34, top]).fill({ color: 0xffffff, alpha: lethal ? 0.95 : 0.7 }); } if (lethal) this.glowAt(gi++, x0 + hd.w / 2, top - 0.3, 3.4, 0.35); }
        else for (let j = 0; j < 7; j++) g.rect(x0 + 0.2 + j * (hd.w - 0.4) / 7, top - 0.03, 0.12, 0.03).fill({ color: 0xffffff, alpha: 0.22 }); }
      const hy = gyh - 8.2, hw2 = 1.5, hh2 = 1.9; const fillT = Math.min(1, H.t / hd.period);   // a huge hourglass in the sky: sand falls as the flip approaches
      g.poly([cxh - hw2, hy - hh2, cxh + hw2, hy - hh2, cxh + 0.12, hy, cxh + hw2, hy + hh2, cxh - hw2, hy + hh2, cxh - 0.12, hy]).stroke({ width: 0.06, color: 0xffffff, alpha: 0.35 });
      const top2 = hh2 * (1 - fillT); g.poly([cxh - hw2 * (top2 / hh2), hy - top2, cxh + hw2 * (top2 / hh2), hy - top2, cxh + 0.1, hy, cxh - 0.1, hy].map((v, i) => (i % 2 === 1 ? v : v))).fill({ color: 0xffffff, alpha: 0.12 }); g.rect(cxh - 0.03, hy, 0.06, hh2).fill({ color: 0xffffff, alpha: H.on ? 0.4 : 0.1 }); }
    // --- debug hit/hurt boxes (F4): what the simulation actually tests
    if (this.debugBoxes) { const st = { width: 0.03, color: 0xffffff, alpha: 0.9 }; const bb = L.boy; g.rect(bp.x - 0.22, bp.y - 0.64, 0.44, 1.28).stroke(st); const sb = bb.swingBox(); if (sb) g.rect(sb.x0, sb.y0, sb.x1 - sb.x0, sb.y1 - sb.y0).fill({ color: 0xffffff, alpha: 0.22 }).stroke(st);
      for (const c of L.stalkers) { const p = c.body.getPosition(); g.rect(p.x - 0.22, p.y - 0.62, 0.44, 1.24).stroke({ width: 0.03, color: 0xaaaaaa, alpha: 0.9 }); } }
    this.fx.draw(g);
    // dust motes near the hero for atmosphere
    const rd = rng(401); for (let i = 0; i < 22; i++) { const x = cam.x + (rd() - 0.5) * 30 + Math.sin(t * 0.3 + i) * 0.6, y = cam.y + (rd() - 0.5) * 13 + Math.cos(t * 0.4 + i * 2) * 0.5; g.circle(x, y, 0.025 + rd() * 0.025).fill({ color: 0xffffff, alpha: 0.18 + rd() * 0.2 }); }
    this.glowLayer.visible = settings.bloom;
  }

  private drawDiscard(g: Graphics, L: Level, x: number, y: number, t: number, _gi: number) {
    const sc = 6.6; const pulse = 1 + Math.sin(t * 0.8) * 0.01; const r = rng(88);
    const o = drawFigure(g, { x, y, facing: -1, scale: sc * pulse, t, hood: 1.1, cloak: 1.6, hunch: 0.4, color: 0x050505, alpha: 0.96, talk: L.boss.active });
    // halo of shattered white masks + hundreds of eyes: "built from the memories of everyone erased"
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + t * 0.07 * (i % 2 ? 1 : -1); const rad = 3.6 + (i % 4) * 0.55; g.ellipse(o.head.x + Math.cos(a) * rad, o.head.y - 0.4 + Math.sin(a) * rad * 0.7, 0.34, 0.46).fill({ color: 0xe0e0e0, alpha: 0.35 + 0.2 * Math.sin(t * 0.6 + i) }); }
    for (let i = 0; i < 46; i++) { const ex = x - 3.2 + r() * 6.4, ey = y - 0.5 - r() * 6.2; if (Math.sin(t * 2 + i * 1.7) > -0.2) g.ellipse(ex, ey, 0.05, 0.075).fill({ color: 0xffffff, alpha: 0.35 + r() * 0.45 }); }
    drawEyes(g, o.head, -1, sc * 0.7, 1);
  }
}
void GREYS;
