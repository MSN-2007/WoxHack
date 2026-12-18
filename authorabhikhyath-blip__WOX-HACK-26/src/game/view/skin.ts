// Character-art skins: drop-in replacement of the procedural silhouette with externally generated art (no code changes needed).
// Three modes (see docs/SKINS.md):  procedural (default)  |  parts (puppet: PNG limbs riding the IK skeleton)  |  frames (per-state frame images).
// NPCs can also be given a single image each (skin.npcs). Everything is loaded from /skins/<id>/skin.json.
import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { Skel } from './rig';

export type PartName = 'head' | 'torso' | 'upperArm' | 'foreArm' | 'thigh' | 'shin' | 'foot' | 'blade';
export interface PartDef { img: string; /** width in metres (bone thickness) */ w: number; /** extra length ratio over the bone (overlap), default 1.08 */ len?: number; /** anchor along the bone axis 0..1 (0 = proximal joint) */ pivot?: number }
export interface SkinManifest {
  id: string; name: string; author?: string; mode: 'procedural' | 'parts' | 'frames'; eyes?: boolean; ribbon?: boolean; note?: string;
  parts?: Partial<Record<PartName, PartDef>>;
  frames?: { fps: number; /** height of the character in metres */ height: number; anchor?: [number, number]; states: Record<string, string[]> };
  npcs?: Record<string, { img: string; height: number; anchor?: [number, number]; flip?: boolean }>;
}
export interface SkinInfo { id: string; name: string; mode: string }

export class Skin {
  m: SkinManifest | null = null; tex = new Map<string, Texture>(); root = new Container(); pool: Sprite[] = []; used = 0; frameSprite: Sprite | null = null; npcSprites = new Map<string, Sprite>(); loadedId = 'procedural';
  get mode() { return this.m?.mode ?? 'procedural'; }
  get eyes() { return this.m?.eyes !== false; }
  get ribbon() { return this.m?.ribbon !== false; }

  static async list(): Promise<SkinInfo[]> {
    try { const r = await fetch('/skins/index.json', { cache: 'no-store' }); if (!r.ok) return []; return await r.json(); } catch { return []; }
  }
  private seq = 0;
  async select(id: string): Promise<boolean> {
    const my = ++this.seq;   // a newer selection wins: stale loads must not overwrite it
    this.root.removeChildren(); this.pool = []; this.used = 0; this.frameSprite = null; this.npcSprites.clear(); this.m = null; this.tex.clear(); this.loadedId = 'procedural';
    if (!id || id === 'procedural') return true;
    try {
      const m: SkinManifest = await (await fetch(`/skins/${id}/skin.json`, { cache: 'no-store' })).json(); if (my !== this.seq) return true; if (m.mode === 'procedural') { this.m = m; this.loadedId = id; return true; }
      const files = new Set<string>(); Object.values(m.parts ?? {}).forEach((p) => p && files.add(p.img)); Object.values(m.frames?.states ?? {}).forEach((a) => a.forEach((f) => files.add(f))); Object.values(m.npcs ?? {}).forEach((n) => files.add(n.img));
      const loaded = await Promise.all([...files].map(async (f) => [f, await Assets.load<Texture>(`/skins/${id}/${f}`)] as const)); if (my !== this.seq) return true;
      loaded.forEach(([f, tx]) => { tx.source.scaleMode = 'linear'; try { tx.source.autoGenerateMipmaps = true; tx.source.style.mipmapFilter = 'linear'; tx.source.updateMipmaps?.(); } catch { /* older GPU path */ } this.tex.set(f, tx); }); this.m = m; this.loadedId = id; return true;
    } catch (e) { console.warn('[skin] failed to load', id, e); this.m = null; return false; }
  }

  private sprite(img: string, z: number): Sprite {
    let s = this.pool[this.used]; if (!s) { s = new Sprite(); this.pool[this.used] = s; this.root.addChild(s); }
    this.used++; s.visible = true; s.texture = this.tex.get(img) ?? Texture.EMPTY; s.zIndex = z; return s;
  }
  private bone(img: string, d: PartDef | undefined, a: { x: number; y: number }, b: { x: number; y: number }, f: number, z: number) {
    if (!d) return; const s = this.sprite(img, z); const dx = b.x - a.x, dy = b.y - a.y; const L = Math.hypot(dx, dy) || 0.01; const p = d.pivot ?? 0; const len = L * (d.len ?? 1.08);
    s.anchor.set(0.5, p); s.position.set(a.x, a.y); s.rotation = Math.atan2(dy, dx) - Math.PI / 2; s.height = len; s.width = d.w * f; // negative width mirrors the texture for left-facing
  }

  /** Update the hero sprites from the skeleton (parts mode) or pick a frame (frames mode). Returns false if this skin does not draw the hero. */
  drawHero(skel: Skel, o: { facing: 1 | -1; state: string; t: number; speed: number; armed?: boolean; progress?: number; phase?: number }): boolean {
    this.used = 0; this.pool.forEach((s) => (s.visible = false)); if (this.frameSprite) this.frameSprite.visible = false; const m = this.m; if (!m) return false; const f = o.facing;
    if (m.mode === 'parts' && m.parts) {
      const P = m.parts; this.root.sortableChildren = true; const lg = skel.legs, ar = skel.arms;
      lg.forEach((l, i) => { const z = i === 0 ? 1 : 6; this.bone(P.thigh?.img ?? '', P.thigh, l.hip, l.knee, f, z); this.bone(P.shin?.img ?? '', P.shin, l.knee, l.foot, f, z); if (P.foot) { const s = this.sprite(P.foot.img, z); s.anchor.set(0.3, 0.8); s.position.set(l.foot.x, l.foot.y); s.width = P.foot.w * f; s.height = P.foot.w * 0.5; } });
      this.bone(P.torso?.img ?? '', P.torso, skel.hip, skel.sh, f, 3);
      ar.forEach((a, i) => { const z = i === 0 ? 4 : 8; this.bone(P.upperArm?.img ?? '', P.upperArm, a.sh, a.el, f, z); this.bone(P.foreArm?.img ?? '', P.foreArm, a.el, a.hand, f, z); });
      if (P.head) { const s = this.sprite(P.head.img, 7); s.anchor.set(0.5, 0.55); s.position.set(skel.head.x, skel.head.y); s.width = P.head.w * f; s.height = P.head.w * ((this.tex.get(P.head.img)?.height ?? 1) / (this.tex.get(P.head.img)?.width ?? 1)); }
      if (P.blade && skel.blade) this.bone(P.blade.img, P.blade, skel.blade.a, skel.blade.b, f, 9);
      return true;
    }
    if (m.mode === 'frames' && m.frames) {
      const F = m.frames; const FB: Record<string, string> = { heavy: 'slash', sprintSlash: 'slash', plunge: 'fall', sprint: 'run', slash: 'idle', fall: 'jump' };
      const key = [o.armed ? o.state + '_armed' : '', o.state, FB[o.state] ?? '', o.armed ? 'idle_armed' : '', 'idle'].find((k) => k && F.states[k]?.length) ?? 'idle'; const list = F.states[key] ?? []; if (!list.length) return false;
      const attack = ['slash', 'heavy', 'sprintSlash', 'plunge'].includes(o.state) && (o.progress ?? -1) >= 0;   // attacks are driven by the swing timeline, not a free-running clock
      const idx = attack ? Math.min(list.length - 1, Math.floor((o.progress as number) * list.length)) : (o.state === 'run' || o.state === 'sprint') && o.phase !== undefined ? Math.floor((((o.phase * (o.state === 'sprint' ? 0.8 : 1)) % 3.8) / 3.8) * list.length) % list.length : Math.floor(o.t * F.fps * (o.state === 'idle' ? 0.3 : 1)) % list.length; const tex = this.tex.get(list[idx]); if (!tex) return false;
      let s = this.frameSprite; if (!s) { s = new Sprite(); this.frameSprite = s; this.root.addChild(s); }
      const an = F.anchor ?? [0.5, 1]; s.visible = true; s.texture = tex; s.anchor.set(an[0], an[1]); const h = F.height; s.height = h; s.width = h * (tex.width / tex.height) * f; s.position.set(0, 0); s.zIndex = 5; return true;
    }
    return false;
  }

  /** A static image for an NPC if the skin provides one. */
  npc(id: string, parent: Container, x: number, y: number, facing: 1 | -1, t: number): boolean {
    const d = this.m?.npcs?.[id]; if (!d) { const old = this.npcSprites.get(id); if (old) old.visible = false; return false; }
    const tex = this.tex.get(d.img); if (!tex) return false; let s = this.npcSprites.get(id); if (!s) { s = new Sprite(tex); this.npcSprites.set(id, s); parent.addChild(s); }
    const an = d.anchor ?? [0.5, 1]; s.visible = true; s.texture = tex; s.anchor.set(an[0], an[1]); const h = d.height * (1 + Math.sin(t * 1.6) * 0.008); s.height = h; s.width = d.height * (tex.width / tex.height) * (d.flip ? -facing : facing); s.position.set(x, y); return true;
  }
}
