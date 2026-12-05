import type { ReactNode } from 'react';
import { TR_MESSAGES, TR_SERVER_MESSAGES } from './messages.tr';

/**
 * BusinessHub internationalisation.
 *
 * The app supports English (the default) and Turkish. The implementation is
 * intentionally small and dependency-free:
 *
 *  - `t()` looks up an English source string in the Turkish catalogue.
 *  - English is returned unchanged when there is no translation. This makes a
 *    missing translation obvious in review rather than showing a raw key.
 *  - `{name}` placeholders are replaced with caller-supplied values, so word
 *    order can change between languages without changing the code.
 *  - The choice is persisted in `localStorage` and reflected in the document
 *    `lang` attribute for assistive technology.
 *
 * Components do not need a React hook to render text: `t()` reads the current
 * locale from this module. The I18nProvider re-renders the tree when the
 * locale changes. Using a module-level function also keeps large pages free of
 * repetitive hook plumbing.
 */

export type Locale = 'en' | 'tr';

export const DEFAULT_LOCALE: Locale = 'en';
export const SUPPORTED_LOCALES: Array<{ id: Locale; label: string; nativeLabel: string }> = [
  { id: 'en', label: 'English', nativeLabel: 'English' },
  { id: 'tr', label: 'Turkish', nativeLabel: 'Türkçe' },
];

const STORAGE_KEY = 'businesshub.language';
const listeners = new Set<() => void>();

function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'tr';
}

/**
 * Read the saved preference. A corrupted or unavailable store must never stop
 * the app from loading, so every failure falls back to English.
 */
function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

let currentLocale: Locale = readStoredLocale();

export function getLocale(): Locale {
  return currentLocale;
}

/** BCP 47 tag used by Intl for dates, numbers and currency. */
export function intlLocale(): string {
  return currentLocale === 'tr' ? 'tr-TR' : 'en-US';
}

function interpolate(message: string, params?: Record<string, string | number>): string {
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

/**
 * Translate an English source string. Unknown strings are returned unchanged
 * so code identifiers and business data can safely pass through.
 */
export function t(source: string, params?: Record<string, string | number>): string {
  if (!source) return source;
  const message = currentLocale === 'tr' ? TR_MESSAGES[source] ?? source : source;
  return interpolate(message, params);
}

/** Translate a resolver validation message. Falls back to the generic message. */
/**
 * Translate a counted phrase.
 *
 * English needs a different word for one and many, while Turkish keeps the
 * noun singular after a numeral ("3 görev", never "3 görevler"). Callers pass
 * both English forms and the catalogue translates whichever form it receives.
 * The `{count}` placeholder is filled in automatically.
 */
export function tCount(
  count: number,
  singular: string,
  plural: string,
  params: Record<string, string | number> = {},
): string {
  const source = currentLocale === 'tr' || count === 1 ? singular : plural;
  return t(source, { count, ...params });
}

export function translateServerMessage(source: string): string {
  if (!source) return source;
  if (currentLocale !== 'tr') return source;
  return TR_SERVER_MESSAGES[source] ?? TR_MESSAGES[source] ?? source;
}

/**
 * Change the active locale, persist it and tell the provider to re-render.
 * Returns the locale that is now active.
 */
export function setLocale(next: Locale): Locale {
  if (!isLocale(next)) return currentLocale;
  currentLocale = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode or a partitioned iframe may reject storage. The in-memory
    // choice still works for this session.
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
  }
  listeners.forEach((listener) => listener());
  return currentLocale;
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Initialise document metadata once, before the first render. */
export function applyDocumentLocale(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLocale;
}

/**
 * Convenience wrapper for components that need to translate a value that may
 * be a string, a React node or undefined. Only strings are translated.
 */
export function tNode(value: ReactNode): ReactNode {
  return typeof value === 'string' ? t(value) : value;
}
