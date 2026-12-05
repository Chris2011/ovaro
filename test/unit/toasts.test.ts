import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TOASTS, toast, toasts } from '@/toast/toasts';

describe('toasts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    toasts.splice(0);
  });
  afterEach(() => vi.useRealTimers());

  it(`shows at most ${MAX_TOASTS}; each new one pushes out the oldest`, () => {
    for (const text of ['one', 'two', 'three', 'four', 'five']) {
      toast({ kind: 'info', text });
    }
    expect(toasts.map((t) => t.text)).toEqual(['three', 'four', 'five']);
  });

  it('removes a toast after its timeout', () => {
    toast({ kind: 'info', text: 'short', timeoutMs: 1000 });
    vi.advanceTimersByTime(1000);
    expect(toasts).toHaveLength(0);
  });
});
