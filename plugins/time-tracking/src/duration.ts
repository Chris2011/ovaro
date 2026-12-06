/**
 * Durations as people type them – `1:30`, `1.5`, `1,5h`, `90m`, `2h 15m` – to minutes; plain numbers are hours.
 * Undefined when the text is not a duration.
 */
export function parseDuration(text: string): number | undefined {
  const s = text.trim().toLowerCase().replace(',', '.');
  if (!s) {
    return undefined;
  }
  const clock = /^(\d+):([0-5]?\d)$/.exec(s);
  if (clock) {
    return Number(clock[1]) * 60 + Number(clock[2]);
  }
  const parts = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/.exec(s);
  if (parts && (parts[1] || parts[2])) {
    return Math.round(Number(parts[1] ?? 0) * 60 + Number(parts[2] ?? 0));
  }
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 60) : undefined;
}

/** Minutes as `2 h 15 min`, `45 min` or `0 min`. */
export function formatMinutes(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h ? (rest ? `${h} h ${rest} min` : `${h} h`) : `${rest} min`;
}

/** Minutes as decimal hours for grids, e.g. `1.5`; empty for none. */
export const hours = (minutes: number): string => (minutes ? String(Math.round((minutes / 60) * 100) / 100) : '');
