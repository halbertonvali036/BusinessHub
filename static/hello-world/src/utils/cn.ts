/**
 * Small shared utilities. Keeping these dependency-free makes the bundle
 * predictable inside the Forge iframe.
 */

/** Join conditional class names. A lightweight alternative to `clsx`. */
export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

/** Human readable initials, e.g. "Amara Okafor" -> "AO". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

const AVATAR_PALETTE = [
  '#2563eb',
  '#4f46e5',
  '#0891b2',
  '#059669',
  '#d97706',
  '#db2777',
  '#7c3aed',
  '#0f766e',
  '#b45309',
  '#be123c',
];

/** Deterministic colour selection so a person keeps the same avatar colour. */
export function avatarColor(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 9973;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

/** Collision-resistant enough for a client-side demo. */
export function uid(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${random}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function percent(value: number, total: number): number {
  if (total <= 0) return 0;
  return clamp(Math.round((value / total) * 100), 0, 100);
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Start-of-day ISO timestamp for the given date (defaults to now). */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** ISO date offset by a number of days from today. */
export function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/** ISO timestamp offset by a number of days (can be negative) from now. */
export function isoOffsetHours(hours: number): string {
  const date = new Date();
  date.setHours(date.getHours() + hours);
  return date.toISOString();
}

// Forge risk scans and Rovo use UTC calendar dates for BusinessHub deadlines.
// A task remains due today through the whole UTC day, even when the viewer's
// local clock has crossed midnight. ISO date-only strings parse as UTC.
export function daysUntil(isoDate: string, now = Date.now()): number {
  const day = 86_400_000;
  return Math.floor(Date.parse(isoDate.slice(0, 10)) / day) - Math.floor(now / day);
}

export function isOverdue(isoDate: string): boolean {
  return daysUntil(isoDate) < 0;
}
