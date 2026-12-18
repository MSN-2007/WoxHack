import type { Language } from '@shared/types';

const LOCALE: Record<Language, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let voicesCache: SpeechSynthesisVoice[] = [];
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length) return resolve((voicesCache = voices));
    const done = () => resolve((voicesCache = window.speechSynthesis.getVoices()));
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}
if (speechSupported()) void loadVoices(); // warm up: Chrome loads voices lazily

/** Best voice for a language: exact locale first, then any voice of that language. */
function pickVoice(voices: SpeechSynthesisVoice[], lang: Language) {
  const norm = (s: string) => s.toLowerCase().replace('_', '-');
  const exact = voices.filter((v) => norm(v.lang) === norm(LOCALE[lang]));
  const any = voices.filter((v) => norm(v.lang).startsWith(lang));
  const list = exact.length ? exact : any;
  return list.find((v) => v.localService) ?? list[0];
}

export function hasVoiceFor(lang: Language): boolean {
  return !!pickVoice(voicesCache, lang);
}

/** Chrome stops long utterances after ~15 s, so speak sentence by sentence. */
function chunks(text: string): string[] {
  return text.split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean);
}

// Keep a reference: Chrome garbage-collects utterances mid-speech otherwise.
let queue: SpeechSynthesisUtterance[] = [];

/**
 * Read text aloud in the person's language using the device's own voices (free, offline).
 * If the device has no voice for that language we read the English text instead,
 * so the person still hears the instruction. Returns the language actually used.
 */
export async function speak(texts: Partial<Record<Language, string>>, lang: Language, onEnd?: () => void): Promise<Language | null> {
  if (!speechSupported()) return null;
  const synth = window.speechSynthesis;
  synth.cancel();
  const voices = await loadVoices();
  let used: Language = lang;
  let voice = texts[lang] ? pickVoice(voices, lang) : undefined;
  if (!voice) {
    used = 'en';
    voice = pickVoice(voices, 'en');
  }
  const parts = chunks(texts[used] ?? texts.en ?? '');
  queue = parts.map((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = voice?.lang ?? LOCALE[used];
    if (voice) u.voice = voice;
    u.rate = 0.92;
    if (i === parts.length - 1) u.onend = u.onerror = () => onEnd?.();
    return u;
  });
  // Safari/Chrome sometimes drop a speak() that comes right after cancel().
  await new Promise((r) => setTimeout(r, 60));
  synth.resume();
  queue.forEach((u) => synth.speak(u));
  if (!queue.length) onEnd?.();
  return used;
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
  queue = [];
}
