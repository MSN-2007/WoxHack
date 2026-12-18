// Procedural monochrome art: layered silhouette backdrops drawn with Canvas2D (blurred for depth of field), gradients and glows.
import { Texture } from 'pixi.js';

export const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
export function mkCanvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; }

export function radialTexture(size: number, stops: [number, string][]): Texture {
  const c = mkCanvas(size, size); const x = c.getContext('2d')!; const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, size, size); return Texture.from(c);
}
export function linearTexture(w: number, h: number, stops: [number, string][], vertical = true): Texture {
  const c = mkCanvas(w, h); const x = c.getContext('2d')!; const g = vertical ? x.createLinearGradient(0, 0, 0, h) : x.createLinearGradient(0, 0, w, 0);
  stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, w, h); return Texture.from(c);
}

type Ctx = CanvasRenderingContext2D;
function jag(x: Ctx, pts: [number, number][]) { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); }

/** A ruined tower / broken pillar: near-vertical sides, jagged shattered top, occasional leaning offset. */
function spire(x: Ctx, cx: number, base: number, w: number, h: number, r: () => number) {
  const top = base - h; const lean = (r() - 0.5) * w * 0.5; const n = 5; const pts: [number, number][] = [[cx - w / 2, base], [cx - w / 2 + lean * 0.3, top + h * 0.12 * r()]];
  for (let i = 1; i < n; i++) { const t = i / n; pts.push([cx - w / 2 + lean + w * t, top - (i % 2 ? r() * h * 0.1 : -r() * h * 0.08)]); }
  pts.push([cx + w / 2 + lean * 0.3, top + h * (0.1 + 0.25 * r())], [cx + w / 2, base]); jag(x, pts);
  if (r() > 0.55) { x.fillRect(cx - w * 0.9, base - h * (0.3 + r() * 0.3), w * 1.8, Math.max(2, h * 0.025)); }   // broken ledge / crossbeam
}
/** Broken gothic arch: two pillars with a partial arc, plus a few jutting stones. */
function arch(x: Ctx, cx: number, base: number, w: number, h: number, r: () => number, inverted = false) {
  const pw = w * 0.16; const y0 = inverted ? base : base; const dir = inverted ? 1 : -1;
  x.beginPath(); x.rect(cx - w / 2, y0 - (inverted ? 0 : h), pw, h); x.rect(cx + w / 2 - pw, y0 - (inverted ? 0 : h) + (r() > 0.5 ? h * 0.25 * (inverted ? -1 : 1) * 0 : 0), pw, h * (0.6 + r() * 0.4)); x.fill();
  x.beginPath(); const a0 = Math.PI, a1 = r() > 0.5 ? 2 * Math.PI : 1.55 * Math.PI; x.arc(cx, y0 + dir * -h + (inverted ? 0 : 0), w / 2 - pw / 2, inverted ? 0 : a0, inverted ? Math.PI : a1, false); x.lineWidth = pw; x.stroke();
}
function floating(x: Ctx, cx: number, cy: number, r0: number, r: () => number) { const pts: [number, number][] = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const rr = r0 * (0.6 + r() * 0.5); pts.push([cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a) * rr * (i > 2 && i < 7 ? 1.3 : 0.6)]); } jag(x, pts); }
function chain(x: Ctx, cx: number, y0: number, len: number, r: () => number) { x.lineWidth = 3; x.beginPath(); x.moveTo(cx, y0); x.bezierCurveTo(cx + (r() - 0.5) * 30, y0 + len * 0.3, cx + (r() - 0.5) * 30, y0 + len * 0.7, cx, y0 + len); x.stroke(); }
function bellShape(x: Ctx, cx: number, y: number, s: number) { x.beginPath(); x.moveTo(cx - s, y + s * 1.4); x.quadraticCurveTo(cx - s * 0.9, y + s * 0.1, cx - s * 0.25, y); x.lineTo(cx + s * 0.25, y); x.quadraticCurveTo(cx + s * 0.9, y + s * 0.1, cx + s, y + s * 1.4); x.closePath(); x.fill(); }

export interface Backdrop { sky: Texture; far: Texture; mid: Texture; fog: Texture; fg: Texture; hang: Texture }
/** Build all background layers for a given render size. Seamless horizontally so they can be tiled and parallax-scrolled. */
export function buildBackdrop(W: number, H: number): Backdrop {
  const sky = linearTexture(4, H, [[0, '#0b0b0b'], [0.32, '#4b4b4b'], [0.58, '#c9c9c9'], [0.74, '#8f8f8f'], [1, '#1b1b1b']]);
  const layer = (blur: number, draw: (x: Ctx, W: number, H: number, wrap: (fn: (ox: number) => void) => void) => void) => {
    const c = mkCanvas(W, H); const x = c.getContext('2d')!; if (blur) x.filter = `blur(${blur}px)`;
    draw(x, W, H, (fn) => { fn(-W); fn(0); fn(W); }); return Texture.from(c);
  };
  const horizon = H * 0.72;
  // FAR: pale hazy skyline of spires and a floating-island cathedral
  const far = layer(Math.max(3, H / 180), (x, w, h, wrap) => {
    const r = rng(7); x.fillStyle = '#7c7c7c'; x.strokeStyle = '#7c7c7c';
    for (let i = 0; i < 16; i++) { const cx = (i + r() * 0.8) * (w / 15); const hh = h * (0.12 + r() * 0.3); const ww = h * (0.05 + r() * 0.06); wrap((ox) => spire(x, cx + ox, horizon + 4, ww, hh, r)); }
    for (let i = 0; i < 4; i++) { const cx = r() * w; wrap((ox) => floating(x, cx + ox, h * (0.2 + r() * 0.2), h * 0.03, r)); }
    wrap((ox) => { x.lineWidth = h * 0.012; arch(x, w * 0.32 + ox, horizon, h * 0.34, h * 0.3, r); });
  });
  // MID: darker ruins, hanging arches (upside-down cathedral), chains and silent bells
  const mid = layer(Math.max(1.5, H / 420), (x, w, h, wrap) => {
    const r = rng(21); x.fillStyle = '#3a3a3a'; x.strokeStyle = '#3a3a3a';
    for (let i = 0; i < 9; i++) { const cx = (i + r() * 0.7) * (w / 8.5); const hh = h * (0.18 + r() * 0.3); wrap((ox) => spire(x, cx + ox, horizon + 8, h * (0.05 + r() * 0.06), hh, r)); }
    for (let i = 0; i < 3; i++) { const cx = (i + 0.3 + r() * 0.5) * (w / 3); wrap((ox) => { x.lineWidth = h * 0.016; arch(x, cx + ox, horizon, h * (0.2 + r() * 0.1), h * (0.28 + r() * 0.1), r); }); }
    for (let i = 0; i < 5; i++) { const cx = r() * w; wrap((ox) => { x.lineWidth = h * 0.008; arch(x, cx + ox, h * 0.0, h * (0.16 + r() * 0.1), h * (0.18 + r() * 0.12), r, true); }); }
    for (let i = 0; i < 4; i++) { const cx = r() * w; const len = h * (0.18 + r() * 0.15); wrap((ox) => { x.lineWidth = Math.max(2, h * 0.004); chain(x, cx + ox, 0, len, r); bellShape(x, cx + ox, len, h * 0.03); }); }
  });
  // FOG: soft white banks
  const fog = (() => { const c = mkCanvas(W, H); const x = c.getContext('2d')!; x.filter = `blur(${Math.max(18, H / 18)}px)`; const r = rng(3); x.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 14; i++) { const cx = r() * W; const cy = H * (0.55 + r() * 0.4); [-W, 0, W].forEach((o) => { x.beginPath(); x.ellipse(cx + o, cy, W * (0.08 + r() * 0.1), H * (0.03 + r() * 0.05), 0, 0, Math.PI * 2); x.fill(); }); }
    return Texture.from(c); })();
  // FOREGROUND (very blurred, black): jagged rocks and broken rebar at the bottom, nothing in the middle
  const fg = layer(Math.max(5, H / 110), (x, w, h, wrap) => {
    const r = rng(33); x.fillStyle = '#000';
    for (let i = 0; i < 7; i++) { const cx = (i + r()) * (w / 6.5); const hh = h * (0.07 + r() * 0.16); wrap((ox) => spire(x, cx + ox, h + 10, h * (0.08 + r() * 0.1), hh, r)); }
    x.fillRect(-10, h * 0.965, w + 20, h * 0.05);
  });
  // HANGING (top edge, black blurred): stalactite ruins and dangling chains
  const hang = layer(Math.max(4, H / 140), (x, w, h, wrap) => {
    const r = rng(55); x.fillStyle = '#000'; x.strokeStyle = '#000';
    for (let i = 0; i < 8; i++) { const cx = (i + r()) * (w / 7.5); const hh = h * (0.05 + r() * 0.16); wrap((ox) => { x.save(); x.translate(cx + ox, 0); x.scale(1, -1); spire(x, 0, 0, h * (0.05 + r() * 0.08), hh, r); x.restore(); }); }
    for (let i = 0; i < 5; i++) { const cx = r() * w; wrap((ox) => { x.lineWidth = Math.max(3, h * 0.006); chain(x, cx + ox, 0, h * (0.1 + r() * 0.2), r); }); }
  });
  return { sky, far, mid, fog, fg, hang };
}

// ---- shared textures
export function makeGlow(): Texture { return radialTexture(128, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]); }
export function makeVignette(w: number, h: number): Texture {
  const c = mkCanvas(w / 2, h / 2); const x = c.getContext('2d')!; const g = x.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.38, c.width / 2, c.height / 2, c.width * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.65, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0.95)'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); return Texture.from(c);
}
export function makeBeam(): Texture { return linearTexture(64, 256, [[0, 'rgba(255,255,255,0)'], [0.15, 'rgba(255,255,255,0.5)'], [0.7, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]); }
