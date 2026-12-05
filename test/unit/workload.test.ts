import { describe, expect, it } from 'vitest';
import { capacityOf, shiftTo, spreadDays, workload } from '@/plugins/builtin/workload/effort';
import { createTaskEntity, createUser } from '@/workspace/schema';

// 2026-11-30 is a Monday.
const task = (init: Parameters<typeof createTaskEntity>[2]) => createTaskEntity('T', 'u', { assigneeId: 'u', ...init });

describe('workload', () => {
  it('spreads effort over working days from start to due, or the due day alone', () => {
    expect(spreadDays(task({ startOn: '2026-12-04', dueOn: '2026-12-07' }))).toEqual(['2026-12-04', '2026-12-07']); // Fri, Mon
    expect(spreadDays(task({ dueOn: '2026-12-05' }))).toEqual(['2026-12-05']); // a Saturday alone stays
    const cells = workload([task({ startOn: '2026-11-30', dueOn: '2026-12-01', estimateMinutes: 240 })], 'minutes', 'days');
    expect(cells.get('u|2026-11-30')?.value).toBe(2);
    expect(workload([task({ startOn: '2026-11-30', dueOn: '2026-12-01' })], 'count', 'weeks').get('u|2026-11-30')?.value).toBe(1);
  });

  it('capacity per day and week, none on weekends and vacation', () => {
    const user = { ...createUser('A', 'a@x'), capacity: 40, vacation: { from: '2026-12-02', to: '2026-12-03' } };
    expect(capacityOf(user, '2026-11-30', 'days')).toBe(8);
    expect(capacityOf(user, '2026-12-02', 'days')).toBe(0);
    expect(capacityOf(user, '2026-11-30', 'weeks')).toBe(24);
  });

  it('moves due and start dates to the dropped column', () => {
    expect(shiftTo(task({ startOn: '2026-11-30', dueOn: '2026-12-01' }), '2026-12-03', 'days')).toEqual({
      dueOn: '2026-12-03',
      startOn: '2026-12-02',
    });
    expect(shiftTo(task({ dueOn: '2026-12-01' }), '2026-12-07', 'weeks')).toEqual({ dueOn: '2026-12-08' });
  });
});
