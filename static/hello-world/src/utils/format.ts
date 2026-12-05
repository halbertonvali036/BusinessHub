/** Formatting helpers shared by tables, charts and cards. */
import { intlLocale } from '../i18n';

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function currencyFormatter(currency: string, compact: boolean, locale: string): Intl.NumberFormat {
  const key = `${locale}:${currency}:${compact ? 'compact' : 'full'}`;
  const existing = currencyFormatters.get(key);
  if (existing) return existing;

  // Only the presentation locale changes. The currency code and the amount are
  // never converted, so a USD record stays a USD record in both languages.
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  });
  currencyFormatters.set(key, formatter);
  return formatter;
}

export function formatCurrency(
  amount: number,
  options: { currency?: string; compact?: boolean; decimals?: boolean } = {},
): string {
  const { currency = 'USD', compact = false, decimals = false } = options;
  const locale = intlLocale();
  if (decimals && !compact) {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return currencyFormatter(currency, compact, locale).format(amount);
}

export function formatNumber(value: number, compact = false): string {
  return new Intl.NumberFormat(intlLocale(), {
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value);
}

export function formatPercent(value: number, decimals = 0): string {
  // The stored value is already a percentage (for example 42 for 42%). Intl
  // expects a fraction, and places the percent sign according to the locale.
  return new Intl.NumberFormat(intlLocale(), {
    style: 'percent',
    maximumFractionDigits: decimals,
  }).format(value / 100);
}

export function formatDate(isoDate: string, style: 'short' | 'medium' | 'long' = 'medium'): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  const options: Intl.DateTimeFormatOptions =
    style === 'short'
      ? { month: 'short', day: 'numeric' }
      : style === 'long'
        ? { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }
        : { month: 'short', day: 'numeric', year: 'numeric' };

  // Date-only values are calendar days. Formatting their midnight UTC value
  // as a local instant can incorrectly move a deadline to the previous day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) options.timeZone = 'UTC';
  return new Intl.DateTimeFormat(intlLocale(), options).format(date);
}

export function formatDateTime(isoDate: string): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(intlLocale(), {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/** Compact relative time such as "3h ago" or "in 2d". */
export function relativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  const diffMs = date.getTime() - Date.now();
  const diffMinutes = Math.round(diffMs / 60_000);
  const formatter = new Intl.RelativeTimeFormat(intlLocale(), { numeric: 'auto' });

  if (Math.abs(diffMinutes) < 60) return formatter.format(diffMinutes, 'minute');
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return formatter.format(diffHours, 'hour');
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) return formatter.format(diffDays, 'day');
  const diffMonths = Math.round(diffDays / 30);
  return formatter.format(diffMonths, 'month');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Escape a value for CSV export. */
function csvCell(value: string | number): string {
  // Spreadsheet apps can interpret user-entered text as a formula on open.
  const text = typeof value === 'string' && /^[\t\r\n]|^\s*[=+\-@]/.test(value)
    ? `'${value}`
    : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/**
 * Trigger a browser download of a CSV built from the records already rendered
 * for this role. The file is produced locally; nothing is uploaded.
 */
export function downloadCsv(filename: string, rows: Array<Record<string, string | number>>): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header] ?? '')).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
