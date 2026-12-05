/** Local calendar dates as `YYYY-MM-DD` strings (no time zone shifts), and small helpers around them. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export const today = (now = new Date()): string => toIsoDate(now);

export function addDays(iso: string, days: number): string {
  const d = fromIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function addMonths(iso: string, months: number): string {
  const d = fromIsoDate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toIsoDate(d);
}

/** Whole days from `a` to `b` (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((fromIsoDate(b).getTime() - fromIsoDate(a).getTime()) / 86_400_000);
}

/** Monday of the week `iso` is in. */
export function startOfWeek(iso: string): string {
  const d = fromIsoDate(iso);
  return addDays(iso, -((d.getDay() + 6) % 7));
}

export const isWeekend = (iso: string): boolean => [0, 6].includes(fromIsoDate(iso).getDay());

/** "Today", "Tomorrow", "Yesterday", weekday within a week, else a short date – in the UI language. */
export function relativeDay(iso: string, locale: string, now = new Date()): { key?: 'today' | 'tomorrow' | 'yesterday'; text: string } {
  const diff = daysBetween(today(now), iso);
  if (diff === 0) {
    return { key: 'today', text: '' };
  }
  if (diff === 1) {
    return { key: 'tomorrow', text: '' };
  }
  if (diff === -1) {
    return { key: 'yesterday', text: '' };
  }
  const d = fromIsoDate(iso);
  if (diff > 1 && diff < 7) {
    return { text: d.toLocaleDateString(locale, { weekday: 'long' }) };
  }
  const sameYear = d.getFullYear() === now.getFullYear();
  return {
    text: d.toLocaleDateString(locale, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }),
  };
}
