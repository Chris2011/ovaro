import { describe, expect, it } from 'vitest';
import { criticalPath, duration, moveDates, type Scheduled } from '../../plugins/view-timeline/src/gantt/gantt';
import { shiftPlan } from '@/workspace/schedule';

const task = (id: string, startOn: string | undefined, dueOn: string | undefined, dependencyIds: string[] = []): Scheduled => ({
  id,
  startOn,
  dueOn,
  dependencyIds,
});
const byId = (...tasks: Scheduled[]) => Object.fromEntries(tasks.map((t) => [t.id, t]));

describe('Gantt scheduling', () => {
  it('duration counts both ends', () => {
    expect(duration(task('a', '2026-12-01', '2026-12-03'))).toBe(3);
    expect(duration(task('a', undefined, '2026-12-03'))).toBe(1);
    expect(duration(task('a', undefined, undefined))).toBeUndefined();
  });

  it('moveDates moves, resizes and refuses a start after the due date', () => {
    const t = task('a', '2026-12-01', '2026-12-03');
    expect(moveDates(t, 'move', 2)).toEqual({ startOn: '2026-12-03', dueOn: '2026-12-05' });
    expect(moveDates(t, 'end', -1)).toEqual({ dueOn: '2026-12-02' });
    expect(moveDates(t, 'start', 5)).toBeUndefined();
    expect(moveDates(task('b', undefined, '2026-12-03'), 'move', 1)).toEqual({ dueOn: '2026-12-04' });
    expect(moveDates(task('b', undefined, '2026-12-03'), 'end', 2)).toEqual({ startOn: '2026-12-03', dueOn: '2026-12-05' });
  });

  it('shiftPlan moves dependents transitively by the same days, keeping their gaps', () => {
    const tasks = byId(
      task('a', '2026-12-01', '2026-12-03'),
      task('b', '2026-12-06', '2026-12-08', ['a']),
      task('c', '2026-12-10', '2026-12-12', ['b']),
      task('free', '2026-12-01', '2026-12-02'),
    );
    expect(shiftPlan(tasks, 'a', { startOn: '2026-12-03', dueOn: '2026-12-05' })).toEqual({
      a: { startOn: '2026-12-03', dueOn: '2026-12-05' },
      b: { startOn: '2026-12-08', dueOn: '2026-12-10' },
      c: { startOn: '2026-12-12', dueOn: '2026-12-14' },
    });
  });

  it('shiftPlan shifts nobody when a task moves earlier or only its start changes', () => {
    const tasks = byId(task('a', '2026-12-01', '2026-12-03'), task('b', '2026-12-06', '2026-12-08', ['a']));
    expect(Object.keys(shiftPlan(tasks, 'a', { startOn: '2026-11-28', dueOn: '2026-11-30' }))).toEqual(['a']);
    expect(Object.keys(shiftPlan(tasks, 'a', { startOn: '2026-12-02' }))).toEqual(['a']);
  });

  it('shiftPlan survives cycles and diamonds, shifting each task once', () => {
    const tasks = byId(
      task('a', '2026-12-01', '2026-12-01', ['d']),
      task('b', '2026-12-02', '2026-12-02', ['a']),
      task('c', '2026-12-02', '2026-12-02', ['a']),
      task('d', '2026-12-03', '2026-12-03', ['b', 'c']),
    );
    const plan = shiftPlan(tasks, 'a', { dueOn: '2026-12-02' });
    expect(plan.d).toEqual({ startOn: '2026-12-04', dueOn: '2026-12-04' });
    expect(plan.a).toEqual({ startOn: '2026-12-01', dueOn: '2026-12-02' });
    expect(Object.keys(plan).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('criticalPath follows the latest blocker back from the task due last', () => {
    const tasks = [
      task('design', '2026-12-01', '2026-12-04'),
      task('copy', '2026-12-01', '2026-12-02'),
      task('build', '2026-12-05', '2026-12-10', ['design', 'copy']),
      task('launch', '2026-12-11', '2026-12-11', ['build']),
      task('side', '2026-12-01', '2026-12-05'),
      task('undated', undefined, undefined, ['side']),
    ];
    expect([...criticalPath(tasks)].sort()).toEqual(['build', 'design', 'launch']);
  });

  it('criticalPath is empty without dates', () => {
    expect(criticalPath([task('a', undefined, undefined)]).size).toBe(0);
  });
});
