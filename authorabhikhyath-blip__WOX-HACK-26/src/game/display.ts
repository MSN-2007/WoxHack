import { settings } from './settings';
/** Fit a 16:9 stage into the window (optionally capped to a chosen window size) and render at renderScale * devicePixelRatio. */
export function layout(): { cssW: number; cssH: number; W: number; H: number } {
  let mw = window.innerWidth, mh = window.innerHeight;
  if (settings.windowRes !== 'auto') { const [w, h] = settings.windowRes.split('x').map(Number); mw = Math.min(mw, w); mh = Math.min(mh, h); }
  let cssW = mw, cssH = Math.round((mw * 9) / 16); if (cssH > mh) { cssH = mh; cssW = Math.round((mh * 16) / 9); }
  const k = Math.min(window.devicePixelRatio || 1, 2) * settings.renderScale;
  return { cssW, cssH, W: Math.max(320, Math.round(cssW * k)), H: Math.max(180, Math.round(cssH * k)) };
}
export function applyCss(canvas: HTMLCanvasElement) {
  const { cssW, cssH } = layout(); canvas.style.width = `${cssW}px`; canvas.style.height = `${cssH}px`;
  const c = document.getElementById('game-container')!; c.style.width = `${cssW}px`; c.style.height = `${cssH}px`;
}
