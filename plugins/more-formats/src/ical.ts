import { dates, type Task } from '@/plugin-api';

/** Escapes a TEXT value (RFC 5545 3.3.11): backslash, semicolon, comma and line breaks. */
export const escapeText = (s: string): string =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Folds a content line at 75 octets (UTF-8, never inside a character); continuation lines start with a space. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    // The leading space of a continuation line counts towards its 75 octets.
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += n;
  }
  out.push(current);
  return out.join('\r\n ');
}

const day = (iso: string) => iso.slice(0, 10).replaceAll('-', '');
const stampOf = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/**
 * An iCalendar file with one all-day entry per task that has a due date: `VEVENT` (shows in every calendar, from the
 * start date or the due date to the end of the due date) or `VTODO` (task lists; status and completion).
 */
export function buildIcs(calendarName: string, tasks: readonly Task[], component: 'VEVENT' | 'VTODO' = 'VEVENT', now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ovaro//Ovaro//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ];
  const stamp = stampOf(now);
  for (const t of tasks) {
    if (!t.dueOn) {
      continue;
    }
    const start = t.startOn && t.startOn < t.dueOn ? t.startOn : t.dueOn;
    lines.push(`BEGIN:${component}`, `UID:${t.id}@ovaro`, `DTSTAMP:${stamp}`);
    // Calendars have no "done" for events: a check mark in front tells them apart.
    lines.push(`SUMMARY:${escapeText(component === 'VEVENT' && t.completed ? `✓ ${t.name}` : t.name)}`);
    if (t.notes) {
      lines.push(`DESCRIPTION:${escapeText(t.notes)}`);
    }
    if (component === 'VEVENT') {
      lines.push(
        `DTSTART;VALUE=DATE:${day(start)}`,
        `DTEND;VALUE=DATE:${day(dates.addDays(t.dueOn, 1))}`,
        'TRANSP:TRANSPARENT',
        'STATUS:CONFIRMED',
      );
    } else {
      if (start < t.dueOn) {
        lines.push(`DTSTART;VALUE=DATE:${day(start)}`);
      }
      lines.push(`DUE;VALUE=DATE:${day(t.dueOn)}`, `STATUS:${t.completed ? 'COMPLETED' : 'NEEDS-ACTION'}`);
      if (t.completed && t.completedAt) {
        lines.push(`COMPLETED:${stampOf(new Date(t.completedAt))}`);
      }
    }
    lines.push(`END:${component}`);
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
