import { createPinia } from 'pinia';
import { setServices, type Services } from '../src/app/services';
import { createField, createProjectEntity, createSection, createTaskEntity, createUser, createWorkspace } from '../src/workspace/schema';
import type { Workspace } from '../src/workspace/types';
import { useWorkspaceStore } from '../src/workspace/workspaceStore';

/** The pinia of all stories (the task widgets read the workspace store). */
export const storyPinia = createPinia();

/**
 * A small workspace for the task widgets' stories – people, a project with a section, a task, a tag and a field – put
 * into the store; commands only log, so clicking around changes nothing.
 */
export function storyWorkspace() {
  const ws: Workspace = createWorkspace('Stories');
  const me = ws.users[ws.meId]!;
  me.name = 'Ada Lovelace';
  for (const [i, [name, email]] of [
    ['Grace Hopper', 'grace@example.org'],
    ['Alan Turing', 'alan@example.org'],
  ].entries()) {
    const u = createUser(name!, email!, i + 1);
    ws.users[u.id] = u;
  }
  const project = createProjectEntity('Launch website', ws.meId, { color: 'blue' });
  const section = createSection(project.id, 'To do');
  project.sectionIds = [section.id];
  ws.projects[project.id] = project;
  ws.sections[section.id] = section;
  const field = createField('Priority', 'enum', {
    options: [
      { id: 'hi', name: 'High', color: 'red', enabled: true },
      { id: 'lo', name: 'Low', color: 'green', enabled: true },
    ],
  });
  ws.customFields[field.id] = field;
  project.customFieldIds = [field.id];
  const task = createTaskEntity('Write the release notes', ws.meId, {
    memberships: [{ projectId: project.id, sectionId: section.id }],
    dueOn: '2026-12-24',
    values: { [field.id]: 'hi' },
  });
  ws.tasks[task.id] = task;
  section.taskIds.push(task.id);
  ws.tags.web = { id: 'web', name: 'web', color: 'aqua' };
  task.tagIds = ['web'];
  useWorkspaceStore(storyPinia).ws = ws;
  setServices({
    run: async (id: string, params?: unknown) => {
      console.info('[story] command', id, params);
      return { ok: true, value: undefined };
    },
  } as unknown as Services);
  return { ws, task, field, project };
}
