import { describe, expect, it } from 'vitest';
import { fuzzyScore } from '@/palette/fuzzyScore';

describe('fuzzyScore', () => {
  it('matches everything for an empty query', () => {
    expect(fuzzyScore('Undo', '  ')).toBe(0);
  });

  it('ranks substrings by position, before scattered letters', () => {
    expect(fuzzyScore('Open settings', 'set')).toBe(5);
    const scattered = fuzzyScore('Open settings', 'ogs');
    expect(scattered).toBeGreaterThanOrEqual(100);
  });

  it('is case-insensitive and needs the letters in order', () => {
    expect(fuzzyScore('Toggle theme', 'TOGGLE')).toBe(0);
    expect(fuzzyScore('abc', 'cba')).toBeUndefined();
  });
});
