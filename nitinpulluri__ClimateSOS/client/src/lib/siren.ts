/**
 * Two-tone siren with Web Audio (no sound file needed).
 * Browsers only allow sound after the person has touched the page, so we keep one
 * shared AudioContext and unlock it on the first tap/key anywhere in the app.
 */
type Ctx = AudioContext;
let ctx: Ctx | null = null;

function getCtx(): Ctx | null {
  if (ctx) return ctx;
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  return ctx;
}

function unlock() {
  const c = getCtx();
  if (!c) return;
  void c.resume();
  // A silent blip: iOS only truly unlocks after a sound starts inside a tap.
  const o = c.createOscillator();
  const g = c.createGain();
  g.gain.value = 0;
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.01);
}

if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'touchstart', 'keydown'] as const) window.addEventListener(ev, unlock, { capture: true, passive: true });
}

export function playSiren(seconds = 3) {
  const c = getCtx();
  if (!c) return;
  void c.resume();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sawtooth';
  gain.gain.value = 0.15;
  const t0 = c.currentTime;
  for (let t = 0; t < seconds; t += 0.5) osc.frequency.setValueAtTime(t % 1 === 0 ? 880 : 660, t0 + t);
  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + seconds);
}
