import { describe, expect, it } from 'vitest';
import { formatMinutes, hours, parseDuration } from '@/plugins/builtin/time-tracking/duration';

describe('time tracking durations', () => {
  it('parses what people type', () => {
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('1.5')).toBe(90);
    expect(parseDuration('1,5h')).toBe(90);
    expect(parseDuration('90m')).toBe(90);
    expect(parseDuration('2h 15m')).toBe(135);
    expect(parseDuration('45 min')).toBe(45);
    expect(parseDuration('')).toBeUndefined();
    expect(parseDuration('soon')).toBeUndefined();
  });

  it('formats minutes', () => {
    expect(formatMinutes(135)).toBe('2 h 15 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(5)).toBe('5 min');
    expect(hours(90)).toBe('1.5');
    expect(hours(0)).toBe('');
  });
});
