import { describe, expect, it } from 'vitest';
import { buildIcs, escapeText, foldLine } from '../../plugins/more-formats/src/ical';
import { createTaskEntity, createWorkspace } from '@/workspace/schema';

describe('iCalendar export', () => {
  it('escapes text values', () => {
    expect(escapeText('a,b;c\\d\nnext')).toBe('a\\,b\\;c\\\\d\\nnext');
  });

  it('folds lines at 75 octets without splitting characters', () => {
    const line = `SUMMARY:${'ä'.repeat(100)}`;
    const folded = foldLine(line).split('\r\n');
    expect(folded.length).toBeGreaterThan(1);
    for (const part of folded) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line);
    expect(folded.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(foldLine('short')).toBe('short');
  });

  it('writes an all-day event per task with a due date', () => {
    const ws = createWorkspace('T');
    const a = createTaskEntity('Launch, v2', ws.meId, { dueOn: '2026-12-31', startOn: '2026-12-29', notes: 'Line 1\nLine 2' });
    const b = createTaskEntity('No date', ws.meId);
    const ics = buildIcs('My tasks', [a, b], 'VEVENT', new Date('2026-12-01T08:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain(`UID:${a.id}@ovaro`);
    expect(ics).toContain('DTSTAMP:20261201T080000Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261229');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('SUMMARY:Launch\\, v2');
    expect(ics).toContain('DESCRIPTION:Line 1\\nLine 2');
  });

  it('writes to-dos with status', () => {
    const ws = createWorkspace('T');
    const done = createTaskEntity('Done', ws.meId, { dueOn: '2026-12-02', completed: true, completedAt: '2026-12-01T10:00:00.000Z' });
    const ics = buildIcs('P', [done], 'VTODO');
    expect(ics).toContain('BEGIN:VTODO');
    expect(ics).toContain('DUE;VALUE=DATE:20261202');
    expect(ics).toContain('STATUS:COMPLETED');
    expect(ics).toContain('COMPLETED:20261201T100000Z');
    expect(ics).not.toContain('DTSTART');
  });
});
