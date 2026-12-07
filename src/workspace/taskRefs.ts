import type { Id, Task, Workspace } from './types';

/**
 * Links between tasks (ADR-010): every task has a number in its workspace (`#123`, given by the server). In a
 * description or comment `#` offers tasks; the link is Markdown, `[#123 Name](task:<id>)`, so it opens the task and
 * keeps working when the number shows nowhere else. The task it points to lists where it is mentioned.
 */

/** `#123`, or nothing while the server has not given the task its number yet. */
export const taskNumber = (task: Pick<Task, 'number'>): string => (typeof task.number === 'number' ? `#${task.number}` : '');

/** The Markdown link to a task. */
export const taskLink = (task: Pick<Task, 'id' | 'name' | 'number'>): string =>
  `[${[taskNumber(task), task.name.replaceAll(/[[\]]/g, '')].filter(Boolean).join(' ')}](task:${task.id})`;

/** Tasks for the `#` picker: a number matches from its start, otherwise the name; open ones first. */
export function findTasks(ws: Workspace, query: string, limit = 6): Task[] {
  const q = query.trim().toLowerCase();
  const all = Object.values(ws.tasks);
  const hits = /^\d+$/.test(q)
    ? all.filter((t) => String(t.number ?? '').startsWith(q))
    : all.filter((t) => t.name.toLowerCase().includes(q));
  return hits.sort((a, b) => Number(a.completed) - Number(b.completed) || (b.number ?? 0) - (a.number ?? 0)).slice(0, limit);
}

/** The task with this number. */
export const taskByNumber = (ws: Workspace, n: number): Task | undefined => Object.values(ws.tasks).find((t) => t.number === n);

/** Where a task is mentioned: other tasks whose description or comments link to it. */
export function mentionsOf(ws: Workspace, taskId: Id): Task[] {
  const link = `(task:${taskId})`;
  const ids = new Set<Id>();
  for (const t of Object.values(ws.tasks)) {
    if (t.id !== taskId && t.notes.includes(link)) {
      ids.add(t.id);
    }
  }
  for (const s of Object.values(ws.stories)) {
    if (s.kind === 'comment' && s.target.type === 'task' && s.target.id !== taskId && s.text.includes(link) && ws.tasks[s.target.id]) {
      ids.add(s.target.id);
    }
  }
  return [...ids].map((id) => ws.tasks[id]!);
}
