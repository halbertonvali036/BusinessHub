import { translateMessage } from '../../static/hello-world/src/i18n/messages.tr.js';

export const languages = [
  { value: 'en', label: 'English' },
  { value: 'tr', label: 'Türkçe' },
];

// UI Kit and Custom UI share the same catalogue. Pass the locale explicitly
// here: native rendering does not depend on browser globals or iframe storage.
export function consoleTranslator(locale) {
  return (source, params) => translateMessage(locale, source, params);
}

export function consoleDate(value, locale) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(date);
}
