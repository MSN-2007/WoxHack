import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Language } from '@shared/types';

interface PrefsState {
  lang: Language;
  largeText: boolean;
  setLang: (lang: Language) => void;
  toggleLargeText: () => void;
}

/** Citizen accessibility preferences, kept on the device. */
export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      lang: 'en',
      largeText: false,
      setLang: (lang) => set({ lang }),
      toggleLargeText: () => set((s) => ({ largeText: !s.largeText })),
    }),
    { name: 'climatesos-prefs' },
  ),
);
