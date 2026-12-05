import { dates } from '@/plugin-api';

/** Pure layout of the calendar: which days a month or week shows and where multi-day bars go. */

export type CalendarMode = 'month' | 'week';

/** The weeks (Monday first) shown for `anchor`: every week touching its month, or just its week. */
export function weeksOf(anchor: string, mode: CalendarMode): string[][] {
  const firstOfMonth = `${anchor.slice(0, 8)}01`;
  const first = dates.startOfWeek(mode === 'month' ? firstOfMonth : anchor);
  const lastOfMonth = dates.addDays(dates.addMonths(firstOfMonth, 1), -1);
  const count = mode === 'week' ? 1 : Math.ceil((dates.daysBetween(first, lastOfMonth) + 1) / 7);
  return Array.from({ length: count }, (_w, w) => Array.from({ length: 7 }, (_d, d) => dates.addDays(first, w * 7 + d)));
}

export interface Span<T> {
  item: T;
  start: string;
  end: string;
}

export interface Bar<T> {
  item: T;
  /** Column indexes within the shown days, inclusive. */
  from: number;
  to: number;
  lane: number;
  /** The span goes on before / after the shown days (square edge). */
  cutStart: boolean;
  cutEnd: boolean;
}

/** Places spans into the shown days of one week; overlapping spans get separate lanes (earliest and longest first). */
export function layoutWeek<T>(days: string[], spans: Span<T>[]): Bar<T>[] {
  const bars: Omit<Bar<T>, 'lane'>[] = [];
  for (const span of spans) {
    const from = days.findIndex((d) => d >= span.start);
    const to = days.filter((d) => d <= span.end).length - 1;
    if (from >= 0 && to >= from) {
      bars.push({ item: span.item, from, to, cutStart: days[from]! > span.start, cutEnd: days[to]! < span.end });
    }
  }
  bars.sort((a, b) => a.from - b.from || b.to - a.to);
  const laneEnds: number[] = [];
  return bars.map((bar) => {
    let lane = laneEnds.findIndex((end) => end < bar.from);
    if (lane < 0) {
      lane = laneEnds.length;
    }
    laneEnds[lane] = bar.to;
    return { ...bar, lane };
  });
}
