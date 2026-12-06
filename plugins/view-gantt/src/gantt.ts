import { dates, type Dated, type Scheduled } from '@/plugin-api';

/** Pure scheduling logic of the Gantt chart: bar dates after a drag and the critical path. */

export type DragMode = 'move' | 'start' | 'end';

export type { Dated, Scheduled };

export const startOf = (t: Dated): string | undefined => t.startOn ?? t.dueOn;
export const endOf = (t: Dated): string | undefined => t.dueOn ?? t.startOn;

/** Length in days, both ends included; undefined without dates. */
export function duration(t: Dated): number | undefined {
  const start = startOf(t);
  const end = endOf(t);
  return start && end ? dates.daysBetween(start, end) + 1 : undefined;
}

/**
 * New dates after dragging a bar by `days`: `move` shifts both, `start`/`end` resize one edge. A task with only a
 * due date keeps having no start when moved, but gets one when resized. Undefined when nothing changes or the start
 * would pass the due date.
 */
export function moveDates(task: Dated, mode: DragMode, days: number): Dated | undefined {
  const start = startOf(task);
  const end = endOf(task);
  if (!days || !start || !end) {
    return undefined;
  }
  const next: Dated = {};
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

/**
 * The critical path: the chain of tasks that sets the project's end. It starts at the task(s) due last and goes back
 * through the blocker that is due latest (the one that holds the task up), tasks without dates left out.
 */
export function criticalPath(tasks: readonly Scheduled[]): Set<string> {
  const byId = new Map(tasks.filter((t) => endOf(t)).map((t) => [t.id, t]));
  const latest = (list: Scheduled[]) => {
    const end = list
      .map((t) => endOf(t)!)
      .sort()
      .at(-1);
    return list.filter((t) => endOf(t) === end);
  };
  const path = new Set<string>();
  const stack = latest([...byId.values()]);
  while (stack.length) {
    const task = stack.pop()!;
    if (path.has(task.id)) {
      continue;
    }
    path.add(task.id);
    const blockers = task.dependencyIds.map((id) => byId.get(id)).filter((t): t is Scheduled => !!t);
    stack.push(...latest(blockers));
  }
  return path;
}
