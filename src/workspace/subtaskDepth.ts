import type { Task, Workspace } from './types';

/**
 * How deep subtasks may go: a top-level task is level 0, its subtasks level 1 … up to the workspace's limit (default
 * 10). Lowering the limit never deletes: subtasks below it move up to the deepest allowed level.
 */
export const DEFAULT_SUBTASK_DEPTH = 10;
export const MAX_SUBTASK_DEPTH = 50;

export const subtaskDepth = (ws: Workspace): number => ws.settings?.subtaskDepth ?? DEFAULT_SUBTASK_DEPTH;

/** The level of a task: 0 for a top-level task, 1 for a subtask, 2 for its subtasks … */
export function levelOf(ws: Workspace, task: Task): number {
  let level = 0;
  for (let up = task.parentId ? ws.tasks[task.parentId] : undefined; up; up = up.parentId ? ws.tasks[up.parentId] : undefined) {
    level++;
  }
  return level;
}

/** How many levels of subtasks hang below a task (0 without subtasks). */
export function heightOf(ws: Workspace, task: Task): number {
  return task.subtaskIds.reduce((h, id) => {
    const sub = ws.tasks[id];
    return sub ? Math.max(h, 1 + heightOf(ws, sub)) : h;
  }, 0);
}

/**
 * Moves every subtask deeper than `depth` up to level `depth`: it then sits next to its ancestor on that level, right
 * after it, in the order the tree had. Returns how many tasks moved.
 */
export function liftDeepSubtasks(ws: Workspace, depth: number): number {
  let moved = 0;
  for (const task of Object.values(ws.tasks)) {
    const parent = task.parentId ? ws.tasks[task.parentId] : undefined;
    if (!parent || !task.subtaskIds.length || levelOf(ws, task) !== depth) {
      continue;
    }
    const below: Task[] = [];
    const collect = (t: Task) => {
      for (const id of t.subtaskIds) {
        const sub = ws.tasks[id];
        if (sub) {
          below.push(sub);
          collect(sub);
        }
      }
      t.subtaskIds = [];
    };
    collect(task);
    let at = parent.subtaskIds.indexOf(task.id) + 1;
    for (const sub of below) {
      sub.parentId = parent.id;
      parent.subtaskIds.splice(at++, 0, sub.id);
      moved++;
    }
  }
  return moved;
}
