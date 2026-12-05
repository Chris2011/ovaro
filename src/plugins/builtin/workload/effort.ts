import { dates, type Id, type Task, type User, type Workspace } from '@/plugin-api';

/**
 * Pure workload maths: how much effort a task is (`count` = 1, `minutes` = estimate in hours, `field:<id>` = a number
 * field such as effort points), spread evenly over the working days from its start to its due date (only the due day
 * when it has no start), and summed per person and column (a day, or a week starting on Monday).
 */
export type Measure = 'count' | 'minutes' | `field:${string}`;

export interface Cell {
  value: number;
  taskIds: Id[];
}

export function effortOf(task: Task, measure: Measure): number {
  if (measure === 'count') {
    return 1;
  }
  if (measure === 'minutes') {
    return (task.estimateMinutes ?? 0) / 60;
  }
  const v = task.values[measure.slice(6)];
  return typeof v === 'number' ? v : Number(v) || 0;
}

/** The days a task's effort is spread over: working days from start to due (all days if they are all weekend). */
export function spreadDays(task: Task): string[] {
  if (!task.dueOn) {
    return [];
  }
  const start = task.startOn && task.startOn <= task.dueOn ? task.startOn : task.dueOn;
  const all: string[] = [];
  for (let d = start; d <= task.dueOn && all.length < 366; d = dates.addDays(d, 1)) {
    all.push(d);
  }
  const work = all.filter((d) => !dates.isWeekend(d));
  return work.length ? work : all;
}

/** Start of the column a day falls in. */
export const columnOf = (day: string, zoom: 'days' | 'weeks'): string => (zoom === 'weeks' ? dates.startOfWeek(day) : day);

/** Effort per person and column (`<userId>|<column start>`) for the given tasks. */
export function workload(tasks: Task[], measure: Measure, zoom: 'days' | 'weeks'): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  for (const task of tasks) {
    const days = spreadDays(task);
    if (!task.assigneeId || !days.length) {
      continue;
    }
    const share = effortOf(task, measure) / days.length;
    for (const day of days) {
      const key = `${task.assigneeId}|${columnOf(day, zoom)}`;
      const cell = cells.get(key) ?? { value: 0, taskIds: [] };
      cell.value += share;
      if (!cell.taskIds.includes(task.id)) {
        cell.taskIds.push(task.id);
      }
      cells.set(key, cell);
    }
  }
  return cells;
}

export const onVacation = (user: User, day: string): boolean => !!user.vacation && day >= user.vacation.from && day <= user.vacation.to;

/** Capacity of a person for a column: capacity per week spread over 5 working days, none on weekends and vacation. */
export function capacityOf(user: User, column: string, zoom: 'days' | 'weeks'): number {
  const perDay = (user.capacity || 0) / 5;
  const days = zoom === 'weeks' ? Array.from({ length: 7 }, (_, i) => dates.addDays(column, i)) : [column];
  return days.filter((d) => !dates.isWeekend(d) && !onVacation(user, d)).length * perDay;
}

/** New dates of a task dropped onto another column: due moves to that column (same weekday when weeks), start follows. */
export function shiftTo(task: Task, column: string, zoom: 'days' | 'weeks'): { dueOn?: string; startOn?: string } {
  if (!task.dueOn) {
    return {};
  }
  const delta = dates.daysBetween(columnOf(task.dueOn, zoom), column);
  if (!delta) {
    return {};
  }
  return { dueOn: dates.addDays(task.dueOn, delta), ...(task.startOn ? { startOn: dates.addDays(task.startOn, delta) } : {}) };
}

/** Tasks a workload looks at: open, with a due date and an assignee, inside the chosen projects (all when none). */
export function workloadTasks(ws: Workspace, projectIds: Id[] | undefined): Task[] {
  const inScope = projectIds ? new Set(projectIds) : undefined;
  return Object.values(ws.tasks).filter((t) => {
    if (t.completed || !t.dueOn || !t.assigneeId) {
      return false;
    }
    if (!inScope) {
      return true;
    }
    let top = t;
    for (let n = 0; top.parentId && ws.tasks[top.parentId] && n < 20; n++) {
      top = ws.tasks[top.parentId]!;
    }
    return top.memberships.some((m) => inScope.has(m.projectId));
  });
}
