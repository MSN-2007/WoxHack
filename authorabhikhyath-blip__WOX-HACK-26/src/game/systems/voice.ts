// Voice: text-to-speech for NPCs (speechSynthesis) + speech-to-text for the player (Web Speech API).
// Both are free, no key, no extra install. Chrome/Edge recommended.
import { settings } from '../settings';

export interface VoiceProfile { pitch: number; rate: number; pick: RegExp }

export function ttsSupported() { return 'speechSynthesis' in window; }
export function stopSpeaking() { if (ttsSupported()) speechSynthesis.cancel(); }

export function speak(text: string, p: VoiceProfile) {
  if (!settings.ttsOn || !ttsSupported() || settings.voice <= 0) return;
  stopSpeaking();
  const u = new SpeechSynthesisUtterance(text.replace(/[*_~`]/g, ''));
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  u.voice = voices.find((v) => p.pick.test(v.name)) ?? voices[0] ?? null;
  u.pitch = p.pitch; u.rate = p.rate; u.volume = settings.voice;
  speechSynthesis.speak(u);
}

type SR = { new (): any };
const SRImpl: SR | undefined = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
export const sttSupported = () => !!SRImpl;

/** Listen once; resolves with the transcript or '' on failure/timeout. */
export function listenOnce(onInterim?: (t: string) => void): { done: Promise<string>; stop: () => void } {
  if (!SRImpl) return { done: Promise.resolve(''), stop: () => {} };
  const rec = new SRImpl(); rec.lang = 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1;
  let final = '';
  const done = new Promise<string>((resolve) => {
    rec.onresult = (e: any) => {
      let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      final = t; onInterim?.(t);
    };
    rec.onerror = () => resolve(final);
    rec.onend = () => resolve(final);
    try { rec.start(); } catch { resolve(''); }
  });
  return { done, stop: () => { try { rec.stop(); } catch { /* noop */ } } };
}

export async function listDevices(): Promise<{ inputs: MediaDeviceInfo[]; outputs: MediaDeviceInfo[]; labelsHidden: boolean }> {
  try {
    let devs = await navigator.mediaDevices.enumerateDevices();
    return {
      inputs: devs.filter((d) => d.kind === 'audioinput'),
      outputs: devs.filter((d) => d.kind === 'audiooutput'),
      labelsHidden: devs.some((d) => d.label === ''),
    };
  } catch { return { inputs: [], outputs: [], labelsHidden: true }; }
}
/** Ask mic permission once so device names become visible. Stream is released immediately. */
export async function unlockDeviceLabels(): Promise<boolean> {
  try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); return true; }
  catch { return false; }
}
