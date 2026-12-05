import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  applyDocumentLocale,
  getLocale,
  setLocale,
  subscribeLocale,
  t,
} from './index';
import type { Locale } from './index';

type I18nContextValue = {
  locale: Locale;
  /** True when the interface is Turkish. Handy for conditional copy. */
  isTurkish: boolean;
  setLanguage: (next: Locale) => void;
  /** Re-exported so components can format with the active locale. */
  translate: typeof t;
};

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Owns the active language.
 *
 * The provider is deliberately thin: the catalogue and persistence live in
 * `i18n/index.ts`. When the language changes the provider re-renders, which
 * re-renders the whole workspace and re-evaluates every `t()` call.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getLocale);

  useEffect(() => {
    applyDocumentLocale();
    return subscribeLocale(() => setLocaleState(getLocale()));
  }, []);

  const setLanguage = useCallback((next: Locale) => {
    setLocale(next);
    setLocaleState(getLocale());
  }, []);

  const value = useMemo<I18nContextValue>(() => ({
    locale,
    isTurkish: locale === 'tr',
    setLanguage,
    translate: t,
  }), [locale, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside an I18nProvider');
  return context;
}
