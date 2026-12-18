// All audio is synthesised in WebAudio (free, zero assets, routable to a chosen output device). No music: ambience + tension, like Limbo.
import { settings } from '../settings';

let ctx: AudioContext | null = null; let master: GainNode | null = null; let noiseBuf: AudioBuffer | null = null;
let windG: GainNode | null = null, staticG: GainNode | null = null, droneG: GainNode | null = null; let hbTimer = 0; let started = false;

export function audioCtx(): AudioContext {
  if (!ctx) { ctx = new AudioContext(); master = ctx.createGain(); master.connect(ctx.destination); applyVolume(); void applySink(); }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
export function applyVolume() { if (master) master.gain.value = settings.master; }
/** Route output to the chosen speaker (Chromium: AudioContext.setSinkId). */
export async function applySink(): Promise<boolean> {
  const c = ctx as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null;
  if (!c || !c.setSinkId) return false;
  try { await c.setSinkId(settings.speakerId === 'default' ? '' : settings.speakerId); return true; } catch { return false; }
}
function noise(): AudioBuffer { const c = audioCtx(); if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; }

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0, bus: AudioNode | null = null) {
  const c = audioCtx(); const t = c.currentTime + delay; const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * settings.sfx, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus ?? master!); o.start(t); o.stop(t + dur + 0.05);
}
function burst(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0, sweepTo?: number) {
  const c = audioCtx(); const t = c.currentTime + delay; const s = c.createBufferSource(); s.buffer = noise(); const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur); f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * settings.sfx, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(master!); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

/** Continuous beds: wind, deep drone, and the static hum of the Unmaking. */
export function startAmbience() {
  if (started) return; const c = audioCtx(); started = true;
  const loop = (hp: number, lp: number, g: GainNode) => { const s = c.createBufferSource(); s.buffer = noise(); s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hp; f.Q.value = 0.5; const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; s.connect(f); f.connect(f2); f2.connect(g); g.connect(master!); s.start(); return f; };
  windG = c.createGain(); windG.gain.value = 0.05; const wf = loop(380, 1400, windG);
  const lfo = c.createOscillator(); const lg = c.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 140; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
  staticG = c.createGain(); staticG.gain.value = 0; loop(3200, 9000, staticG);
  droneG = c.createGain(); droneG.gain.value = 0.05; for (const f of [55, 58.2, 82.4]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = f > 80 ? 0.3 : 1; o.connect(g); g.connect(droneG); o.start(); } droneG.connect(master!);
}
export function stopAmbience() { if (!ctx) return; windG?.gain.setTargetAtTime(0, ctx.currentTime, 0.3); staticG?.gain.setTargetAtTime(0, ctx.currentTime, 0.3); droneG?.gain.setTargetAtTime(0, ctx.currentTime, 0.3); started = false; setHeartbeat(0); }
/** wallProximity 0..1 (static hum), tension 0..1 (drone), wind 0..1. */
export function setMood(m: { wall: number; tension: number; wind: number }) {
  if (!ctx || !started) return; const t = ctx.currentTime; const v = settings.sfx;
  staticG?.gain.setTargetAtTime(m.wall * 0.16 * v, t, 0.25); droneG?.gain.setTargetAtTime((0.04 + m.tension * 0.1) * v, t, 0.5); windG?.gain.setTargetAtTime((0.035 + m.wind * 0.16) * v, t, 0.2);
}
export function setHeartbeat(bpm: number) {
  clearInterval(hbTimer); hbTimer = 0; if (bpm <= 0) return;
  const beat = () => { tone(58, 0.16, 'sine', 0.35, 38); tone(52, 0.16, 'sine', 0.28, 34, 0.17); };
  beat(); hbTimer = window.setInterval(beat, (60 / bpm) * 1000);
}

const raw = {
  jump: () => burst(0.12, 0.12, 700, 0.8, 'bandpass', 0, 1800),
  land: (v = 6) => { burst(0.11, Math.min(0.3, 0.08 + v * 0.012), 180, 0.7, 'lowpass'); tone(70, 0.1, 'sine', 0.15, 45); },
  step: () => burst(0.05, 0.05 + Math.random() * 0.03, 500 + Math.random() * 300, 1, 'bandpass'),
  thunder: () => { burst(1.8, 0.2, 90, 0.6, 'lowpass'); },
  deny: () => { tone(180, 0.09, 'square', 0.06, 120); },
  swing: () => burst(0.16, 0.13, 900, 0.9, 'bandpass', 0, 2600),
  dash: () => burst(0.18, 0.16, 500, 0.7, 'bandpass', 0, 3000),
  hit: () => { burst(0.1, 0.26, 1400, 1.2, 'bandpass'); tone(150, 0.12, 'square', 0.1, 70); },
  hurt: () => { tone(210, 0.28, 'sawtooth', 0.18, 70); burst(0.2, 0.15, 400, 0.7, 'lowpass'); },
  die: () => { tone(90, 0.9, 'sawtooth', 0.2, 30); burst(0.7, 0.14, 300, 0.6, 'lowpass', 0, 80); },
  pickup: () => { tone(520, 0.3, 'sine', 0.16, 780); tone(1040, 0.5, 'sine', 0.08, undefined, 0.05); },
  lantern: () => { [392, 523, 659].forEach((f, i) => tone(f, 0.7, 'sine', 0.11, undefined, i * 0.1)); burst(0.5, 0.05, 2500, 1.2); },
  chime: (loud = 1) => { [110, 220.5, 331, 553].forEach((f, i) => tone(f, 2.4 - i * 0.3, 'sine', 0.16 * loud / (i + 1), undefined, 0, null)); burst(0.15, 0.1 * loud, 800, 0.7); },
  bellFar: () => { [110, 221].forEach((f) => tone(f, 3, 'sine', 0.09)); },
  shatter: () => { burst(0.5, 0.2, 2500, 0.8, 'highpass', 0, 900); burst(0.35, 0.18, 300, 0.8, 'lowpass'); },
  gate: () => { burst(2.2, 0.16, 90, 0.6, 'lowpass', 0, 50); tone(48, 2.2, 'sawtooth', 0.07, 30); },
  maskWrong: () => { tone(180, 0.5, 'sawtooth', 0.2, 60); burst(0.5, 0.22, 3000, 0.9, 'highpass'); },
  maskRight: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.6, 'sine', 0.1, undefined, i * 0.07)); },
  rubble: () => { burst(0.4, 0.25, 160, 0.7, 'lowpass'); burst(0.2, 0.12, 2200, 1, 'highpass', 0.05); },
  gust: () => burst(1.4, 0.14, 300, 0.5, 'bandpass', 0, 1500),
  growl: (who = 'stalker') => { tone(who === 'stalker' ? 95 : 70, 0.5, 'sawtooth', 0.12, who === 'stalker' ? 60 : 45); burst(0.5, 0.08, 220, 1, 'bandpass'); },
  wave: () => { tone(60, 0.9, 'sawtooth', 0.14, 120); burst(0.8, 0.12, 400, 0.7, 'bandpass', 0, 3000); },
  seal: () => { tone(300, 0.6, 'square', 0.1, 90); burst(0.8, 0.25, 4000, 0.8, 'highpass', 0, 1200); tone(40, 1.4, 'sine', 0.2); },
  select: () => tone(520, 0.05, 'square', 0.05),
  confirm: () => { tone(330, 0.12, 'sine', 0.1); tone(495, 0.18, 'sine', 0.1, undefined, 0.07); },
  bridge: () => { burst(1.6, 0.16, 120, 0.7, 'lowpass', 0, 200); },
  blip: (pitch: number) => tone(pitch * (0.92 + Math.random() * 0.16), 0.05, 'triangle', 0.05),
};

// ---- optional sample layer: drop CC0 sounds into public/audio/ and list them in public/audio/manifest.json:
//      { "hit": ["hit1.wav", "hit2.ogg"], "chime": ["bell.mp3"], ... }  (keys = the sfx names above). Missing keys keep the synth sound.
const samples = new Map<string, AudioBuffer[]>(); let sampleLoad: Promise<void> | null = null;
export function loadSamples(): Promise<void> {
  if (sampleLoad) return sampleLoad;
  sampleLoad = (async () => {
    try {
      const r = await fetch('/audio/manifest.json', { cache: 'no-store' }); if (!r.ok) return; const m = (await r.json()) as Record<string, string[]>; const c = audioCtx();
      await Promise.all(Object.entries(m).map(async ([k, files]) => { if (k.startsWith('_')) return; const bufs: AudioBuffer[] = []; for (const f of files) { try { const ab = await (await fetch(`/audio/${f}`)).arrayBuffer(); bufs.push(await c.decodeAudioData(ab)); } catch { /* skip a bad file */ } } if (bufs.length) samples.set(k, bufs); }));
      if (samples.size) console.info('[audio] loaded sample overrides:', [...samples.keys()].join(', '));
    } catch { /* no manifest: synth only */ }
  })();
  return sampleLoad;
}
function playSample(name: string, vol = 1): boolean {
  const b = samples.get(name); if (!b) return false; const c = audioCtx(); const s = c.createBufferSource(); s.buffer = b[Math.floor(Math.random() * b.length)];
  s.playbackRate.value = 0.93 + Math.random() * 0.14;           // pitch variance: repeated sounds never habituate into noise
  const g = c.createGain(); g.gain.value = vol * settings.sfx * (0.85 + Math.random() * 0.3); s.connect(g); g.connect(master!); s.start(); return true;
}
type Raw = typeof raw;
export const sfx = Object.fromEntries(Object.entries(raw).map(([k, fn]) => [k, (...a: unknown[]) => { if (k !== 'blip' && playSample(k)) return; (fn as (...x: unknown[]) => void)(...a); }])) as Raw;
