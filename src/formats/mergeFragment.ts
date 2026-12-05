import { myTasksProject, sectionOf } from '@/workspace/queries';
import { addMyTasks } from '@/workspace/schema';
import type { Id, Workspace } from '@/workspace/types';
import type { WorkspaceFragment } from './formats';

/**
 * Adds an imported fragment to a workspace: records are copied in (existing ids are kept, not overwritten), new people
 * get a My tasks list, and assigned top-level tasks show up in their assignee's My tasks. Returns the new task ids.
 */
export function mergeFragment(ws: Workspace, fragment: WorkspaceFragment): Id[] {
  const keys = [
    'users',
    'teams',
    'customFields',
    'tags',
    'projects',
    'sections',
    'tasks',
    'stories',
    'goals',
    'portfolios',
    'pages',
  ] as const;
  for (const key of keys) {
    const target = ws[key] as Record<string, unknown>;
    for (const [id, value] of Object.entries((fragment[key] ?? {}) as Record<string, unknown>)) {
      if (!(id in target)) {
        target[id] = JSON.parse(JSON.stringify(value));
      }
    }
  }
  for (const id of Object.keys(fragment.users ?? {})) {
    if (!myTasksProject(ws, id)) {
      addMyTasks(ws, id);
    }
  }
  const added = Object.keys(fragment.tasks ?? {});
  for (const id of added) {
    const task = ws.tasks[id];
    if (!task?.assigneeId || task.parentId) {
      continue;
    }
    const mine = myTasksProject(ws, task.assigneeId);
    const first = mine && ws.sections[mine.sectionIds[0]!];
    if (mine && first && !sectionOf(ws, id, mine.id)) {
      first.taskIds.push(id);
    }
  }
  return added;
}
