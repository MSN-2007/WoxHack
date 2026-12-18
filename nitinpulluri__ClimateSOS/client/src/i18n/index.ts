import { useCallback } from 'react';
import type { Language } from '@shared/types';
import { usePrefs } from '@/store/prefs';
import { dictionaries, type I18nKey } from './dictionary';

export type { I18nKey };

export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', te: 'తెలుగు', hi: 'हिंदी' };

export function translate(lang: Language, key: I18nKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[lang][key] ?? dictionaries.en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** `const t = useT(); t('imSafe')` — re-renders when the language changes. */
export function useT() {
  const lang = usePrefs((s) => s.lang);
  return useCallback((key: I18nKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}
