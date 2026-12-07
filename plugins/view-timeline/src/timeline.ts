import { dates } from '@/plugin-api';

/** Pure geometry of Timeline and Gantt: zoom scales, the time axis, bar dates after a drag, arrow paths. */

export type Zoom = 'days' | 'weeks' | 'months' | 'quarters';
export type Unit = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type DragMode = 'move' | 'start' | 'end';

export const ZOOMS: Zoom[] = ['days', 'weeks', 'months', 'quarters'];
export const PX_PER_DAY: Record<Zoom, number> = { days: 32, weeks: 12, months: 4, quarters: 1.5 };
/** The two header rows per zoom: the coarse unit on top, the fine one below. */
export const UNITS: Record<Zoom, [Unit, Unit]> = {
  days: ['month', 'day'],
  weeks: ['month', 'week'],
  months: ['year', 'month'],
  quarters: ['year', 'quarter'],
};

interface Dated {
  startOn?: string;
  dueOn?: string;
}
export const startOf = (t: Dated): string | undefined => t.startOn ?? t.dueOn;
export const endOf = (t: Dated): string | undefined => t.dueOn ?? t.startOn;

const firstOfMonth = (iso: string) => `${iso.slice(0, 8)}01`;

/** The first day of the unit after the one `iso` is in. */
export function nextUnit(iso: string, unit: Unit): string {
  switch (unit) {
    case 'day':
      return dates.addDays(iso, 1);
    case 'week':
      return dates.addDays(dates.startOfWeek(iso), 7);
    case 'month':
      return dates.addMonths(firstOfMonth(iso), 1);
    case 'quarter': {
      const month = Number(iso.slice(5, 7)) - 1;
      return dates.addMonths(`${iso.slice(0, 5)}${String(month - (month % 3) + 1).padStart(2, '0')}-01`, 3);
    }
    case 'year':
      return `${Number(iso.slice(0, 4)) + 1}-01-01`;
  }
}

/** Shown days: all dates and today, with room around them; starts on a Monday (days, weeks) or a month's first. */
export function axisRange(all: string[], today: string, zoom: Zoom): { from: string; to: string } {
  const sorted = [today, ...all].sort();
  const pad = { days: 14, weeks: 28, months: 60, quarters: 120 }[zoom];
  const early = dates.addDays(sorted[0]!, -pad);
  return {
    from: zoom === 'days' || zoom === 'weeks' ? dates.startOfWeek(early) : firstOfMonth(early),
    to: dates.addDays(sorted.at(-1)!, pad * 2),
  };
}

/** The axis cut into units: each starts at `date` (clipped to `from`) and lasts `days`. */
export function ticks(from: string, to: string, unit: Unit): { date: string; days: number }[] {
  const out: { date: string; days: number }[] = [];
  for (let cur = from; cur <= to;) {
    const next = nextUnit(cur, unit);
    const end = next <= to ? next : dates.addDays(to, 1);
    out.push({ date: cur, days: dates.daysBetween(cur, end) });
    cur = next;
  }
  return out;
}

/**
 * New dates after dragging a bar by `days`: `move` shifts both, `start`/`end` resize one edge. A task with only a
 * due date keeps having none for start when moved, but gets one when resized. Undefined when nothing changes or
 * the start would pass the due date.
 */
export function moveDates(task: Dated, mode: DragMode, days: number): { startOn?: string; dueOn?: string } | undefined {
  const start = startOf(task);
  const end = endOf(task);
  if (!days || !start || !end) {
    return undefined;
  }
  const next: { startOn?: string; dueOn?: string } = {};
  if (mode === 'start' || (mode === 'move' && task.startOn)) {
    next.startOn = dates.addDays(start, days);
  }
  if (mode === 'end' && !task.startOn) {
    next.startOn = start;
  }
  if (mode !== 'start') {
    next.dueOn = dates.addDays(end, days);
  }
  const newStart = next.startOn ?? task.startOn;
  const newEnd = next.dueOn ?? task.dueOn;
  return newStart && newEnd && newStart > newEnd ? undefined : next;
}

/** Elbow arrow from the end of a blocker (x1, y1) to the start of the task waiting for it (x2, y2). */
export const arrowPath = (x1: number, y1: number, x2: number, y2: number): string => `M${x1},${y1} h8 V${y2} H${x2}`;
