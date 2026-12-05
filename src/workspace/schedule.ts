import { addDays, daysBetween } from '@/shared/dates';

/** Scheduling shared by the date views: how a date change moves the tasks that wait for it. */

export interface Dated {
  startOn?: string;
  dueOn?: string;
}
/** What the scheduling needs of a task. */
export interface Scheduled extends Dated {
  id: string;
  /** Tasks this one waits for. */
  dependencyIds: readonly string[];
}

const startOf = (t: Dated): string | undefined => t.startOn ?? t.dueOn;
const endOf = (t: Dated): string | undefined => t.dueOn ?? t.startOn;

/**
 * The dates to write when task `id` gets `next` (fields left out stay). When its end moves later, every task that
 * (transitively) waits for it moves by the same number of days, so the gaps between them stay. Moving earlier
 * shifts nobody. Returns the new dates per changed task, the moved task included.
 */
export function shiftPlan(tasks: Readonly<Record<string, Scheduled>>, id: string, next: Dated): Record<string, Dated> {
  const task = tasks[id];
  if (!task) {
    return {};
  }
  const moved = { startOn: next.startOn ?? task.startOn, dueOn: next.dueOn ?? task.dueOn };
  const plan: Record<string, Dated> = { [id]: moved };
  const oldEnd = endOf(task);
  const newEnd = endOf(moved);
  const delta = oldEnd && newEnd ? daysBetween(oldEnd, newEnd) : 0;
  if (delta <= 0) {
    return plan;
  }
  const waiting = new Map<string, Scheduled[]>();
  for (const t of Object.values(tasks)) {
    for (const blocker of t.dependencyIds) {
      waiting.set(blocker, [...(waiting.get(blocker) ?? []), t]);
    }
  }
  const queue = [id];
  while (queue.length) {
    for (const dependent of waiting.get(queue.shift()!) ?? []) {
      if (plan[dependent.id] || !startOf(dependent)) {
        continue;
      }
      plan[dependent.id] = {
        startOn: dependent.startOn && addDays(dependent.startOn, delta),
        dueOn: dependent.dueOn && addDays(dependent.dueOn, delta),
      };
      queue.push(dependent.id);
    }
  }
  return plan;
}
