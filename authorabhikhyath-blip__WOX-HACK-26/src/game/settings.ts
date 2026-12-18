// Persistent player settings (localStorage). Single source of truth for menu + game.
export type BrainMode = 'auto' | 'cloud' | 'offline';

export interface Settings {
  windowRes: string;        // 'auto' | '1280x720' | ...
  renderScale: number;      // 0.5..1 internal resolution (performance)
  grain: number;            // 0..1 film grain
  bloom: boolean;
  assist: boolean;          // adaptive help after repeated deaths (autonomy: can be turned off)
  skin: string;             // character art style id ('procedural' = built-in silhouette)
  post: boolean;            // advanced shader effects (godrays, glitch, shockwave, zoom blur)
  accent: boolean;          // story-doc red accent (ribbon, danger, portal). Default OFF = strict black & white
  master: number; sfx: number; voice: number;
  ttsOn: boolean;
  micId: string; speakerId: string;
  shake: number;            // 0..1 screenshake amount
  chatty: number;           // 0..1 pet barks frequency
  brain: BrainMode;
  stickDeadzone: number;    // 0..0.6 ignored stick travel
  deadzoneType: 'radial' | 'axial' | 'off';
  saver: boolean;           // battery saver: 30 fps, no shader effects, 75% render scale
  moveSmooth: number;       // 0..1 ramps horizontal input over a couple of frames (calms twitchy movement)
}

export const DEFAULTS: Settings = {
  windowRes: 'auto', renderScale: 1, grain: 0.45, bloom: true, post: true, assist: true, skin: 'hero-sheet', accent: false,
  master: 0.8, sfx: 0.7, voice: 0.9, ttsOn: true,
  micId: 'default', speakerId: 'default',
  shake: 0.7, chatty: 0.6, brain: 'auto', stickDeadzone: 0.3, deadzoneType: 'radial', moveSmooth: 0.35, saver: false,
};

const KEY = 'wox.settings.v2';
export const settings: Settings = (() => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
})();

type Listener = () => void;
const listeners = new Set<Listener>();
export const onSettingsChange = (fn: Listener) => { listeners.add(fn); return () => listeners.delete(fn); };
export function saveSettings(): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
  listeners.forEach((l) => l());
}
