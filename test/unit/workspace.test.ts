import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryBackend } from '@/backend/memoryBackend';
import { CommandRegistry } from '@/commands/registry';
import { addDays, today } from '@/shared/dates';
import { registerProjectCommands } from '@/workspace/projectCommands';
import { paletteItems } from '@/palette/paletteItems';
import { matchesSearch } from '@/plugin-host/pluginSearch';
import { groupTasks, myTasksProject, projectTasks, searchWorkspace, sectionOf } from '@/workspace/queries';
import { createWorkspace, migrateWorkspace } from '@/workspace/schema';
import { createDemoWorkspace } from '../fixtures/demoWorkspace';
import { nextOccurrence, registerTaskCommands } from '@/workspace/taskCommands';
import { createWorkspaceHistory, useWorkspaceStore } from '@/workspace/workspaceStore';

function setup() {
  setActivePinia(createPinia());
  const store = useWorkspaceStore();
  store.ws = createWorkspace('Test');
  const history = createWorkspaceHistory(store);
  const commands = new CommandRegistry((label, fn) => history.transact(label, fn));
  registerTaskCommands(commands, store);
  registerProjectCommands(commands, store);
  const run = async <R = unknown>(id: string, params?: unknown): Promise<R> => {
    const r = await commands.execute<R>(id, params);
    if (!r.ok) {
      throw r.error;
    }
    return r.value;
  };
  return { store, history, commands, run };
}

describe('workspace commands', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('creates a project with sections and tasks in order, each one undo step', async () => {
    const pid = await s.run<string>('project.create', { name: 'Launch', sections: ['To do', 'Done'] });
    const [todo] = s.store.ws.projects[pid]!.sectionIds;
    const a = await s.run<string>('task.create', { name: 'A', sectionId: todo });
    const b = await s.run<string>('task.create', { name: 'B', sectionId: todo });
    await s.run('task.create', { name: 'A2', sectionId: todo, afterId: a });
    expect(projectTasks(s.store.ws, pid).map((t) => t.name)).toEqual(['A', 'A2', 'B']);
    s.history.undo();
    expect(projectTasks(s.store.ws, pid).map((t) => t.name)).toEqual(['A', 'B']);
    expect(s.store.ws.tasks[b]!.memberships[0]).toEqual({ projectId: pid, sectionId: todo });
  });

  it('assigning puts the task into the assignee’s My tasks and takes it out of the previous one', async () => {
    const pid = await s.run<string>('project.create', { name: 'P' });
    const other = 'u2';
    s.store.ws.users[other] = { ...s.store.ws.users[s.store.ws.meId]!, id: other, name: 'Mara' };
    const { addMyTasks } = await import('@/workspace/schema');
    addMyTasks(s.store.ws, other);
    const id = await s.run<string>('task.create', { name: 'T', projectId: pid, assigneeId: s.store.ws.meId });
    expect(sectionOf(s.store.ws, id, myTasksProject(s.store.ws)!.id)).toBeTruthy();
    await s.run('task.update', { id, assigneeId: other });
    expect(sectionOf(s.store.ws, id, myTasksProject(s.store.ws)!.id)).toBeUndefined();
    expect(sectionOf(s.store.ws, id, myTasksProject(s.store.ws, other)!.id)).toBeTruthy();
    expect(s.store.ws.tasks[id]!.followerIds).toContain(other);
  });

  it('multi-homes a task and moves it between sections', async () => {
    const p1 = await s.run<string>('project.create', { name: 'P1', sections: ['A', 'B'] });
    const p2 = await s.run<string>('project.create', { name: 'P2' });
    const id = await s.run<string>('task.create', { name: 'T', projectId: p1 });
    await s.run('task.addToProject', { id, projectId: p2 });
    expect(s.store.ws.tasks[id]!.memberships.map((m) => m.projectId)).toEqual([p1, p2]);
    const b = s.store.ws.projects[p1]!.sectionIds[1]!;
    await s.run('task.move', { id, sectionId: b });
    expect(sectionOf(s.store.ws, id, p1)!.id).toBe(b);
    expect(sectionOf(s.store.ws, id, p2)).toBeTruthy();
  });

  it('a "done" section completes tasks moved into it', async () => {
    const pid = await s.run<string>('project.create', { name: 'P', sections: ['Doing', 'Done'] });
    const done = s.store.ws.projects[pid]!.sectionIds[1]!;
    await s.run('section.update', { id: done, marksComplete: true });
    const id = await s.run<string>('task.create', { name: 'T', projectId: pid });
    await s.run('task.move', { id, sectionId: done });
    expect(s.store.ws.tasks[id]!.completed).toBe(true);
  });

  it('refuses dependency cycles and self-parenting', async () => {
    const pid = await s.run<string>('project.create', { name: 'P' });
    const a = await s.run<string>('task.create', { name: 'A', projectId: pid });
    const b = await s.run<string>('task.create', { name: 'B', projectId: pid });
    await s.run('task.addDependency', { id: b, blockedById: a });
    const r = await s.commands.execute('task.addDependency', { id: a, blockedById: b });
    expect(r.ok ? '' : r.error.code).toBe('task.dependencyCycle');
    await s.run('task.setParent', { id: b, parentId: a });
    const r2 = await s.commands.execute('task.setParent', { id: a, parentId: b });
    expect(r2.ok ? '' : r2.error.code).toBe('task.cycle');
  });

  it('completing a recurring task leaves the next occurrence behind', async () => {
    const pid = await s.run<string>('project.create', { name: 'P' });
    const due = today();
    const id = await s.run<string>('task.create', { name: 'Weekly report', projectId: pid, dueOn: due });
    await s.run('task.update', { id, recurrence: { freq: 'weekly', interval: 1 } });
    await s.run('task.complete', { id });
    const open = projectTasks(s.store.ws, pid).filter((t) => !t.completed);
    expect(open).toHaveLength(1);
    expect(open[0]!.dueOn).toBe(addDays(due, 7));
  });

  it('deletes a task with its subtasks and undo brings them back', async () => {
    const pid = await s.run<string>('project.create', { name: 'P' });
    const parent = await s.run<string>('task.create', { name: 'Parent', projectId: pid });
    const child = await s.run<string>('task.create', { name: 'Child', parentId: parent });
    await s.run('task.delete', { id: parent });
    expect(s.store.ws.tasks[parent]).toBeUndefined();
    expect(s.store.ws.tasks[child]).toBeUndefined();
    s.history.undo();
    expect(s.store.ws.tasks[child]!.parentId).toBe(parent);
  });

  it('custom fields: enum options validated, numbers converted, group by field', async () => {
    const pid = await s.run<string>('project.create', { name: 'P' });
    const fid = await s.run<string>('field.create', { name: 'Priority', type: 'enum', options: ['High', 'Low'], projectId: pid });
    const id = await s.run<string>('task.create', { name: 'T', projectId: pid });
    const high = s.store.ws.customFields[fid]!.options[0]!.id;
    await s.run('task.setField', { id, fieldId: fid, value: high });
    const bad = await s.commands.execute('task.setField', { id, fieldId: fid, value: 'nope' });
    expect(bad.ok).toBe(false);
    const groups = groupTasks(s.store.ws, s.store.ws.projects[pid]!, { groupBy: `field:${fid}` });
    expect(groups.map((g) => g.label)).toEqual(['High']);
  });
});

describe('search inside a project', () => {
  it('finds the tasks and subtasks of the open project first, then everything else', async () => {
    const { store, run, commands } = setup();
    const here = await run<string>('project.create', { name: 'Here' });
    const there = await run<string>('project.create', { name: 'There' });
    await run('task.create', { name: 'Report', projectId: there });
    const parent = await run<string>('task.create', { name: 'Yearly report', projectId: here });
    await run('task.create', { name: 'Draft the report', parentId: parent });
    const titles = (projectId?: string) => searchWorkspace(store.ws, 'report', 30, projectId).map((h) => h.title);
    expect(titles()[0]).toBe('Report');
    expect(titles(here)).toEqual(['Yearly report', 'Draft the report', 'Report']);
    expect(searchWorkspace(store.ws, 'report', 2, here).every((h) => h.here)).toBe(true);
    const groups = paletteItems(store.ws, commands, 'report', here).map((i) => i.group);
    expect(groups.slice(0, 3)).toEqual(['here', 'here', 'tasks']);
  });

  it('many matching tasks never push the projects out; projects get their own section', async () => {
    const { store, run, commands } = setup();
    const pid = await run<string>('project.create', { name: 'Notes' });
    for (let i = 0; i < 50; i++) {
      await run('task.create', { name: `Note ${i}`, projectId: pid });
    }
    const items = paletteItems(store.ws, commands, 'note').filter((i) => i.group !== 'commands' && i.group !== 'create');
    expect(items[0]).toMatchObject({ group: 'projects', label: 'Notes' });
    expect(items.slice(1).every((i) => i.group === 'tasks')).toBe(true);
    expect(paletteItems(store.ws, commands, '# no').map((i) => i.label)).toEqual(['Notes']);
  });
});

describe('plugin search', () => {
  it('needs every word somewhere in the texts; nothing typed finds all', () => {
    expect(matchesSearch('', 'Asana sync')).toBe(true);
    expect(matchesSearch(' SYNC  projects ', 'Asana sync', 'Keeps projects in step')).toBe(true);
    expect(matchesSearch('sync jira', 'Asana sync', undefined)).toBe(false);
  });
});

describe('workspace data', () => {
  it('the demo workspace is valid and searchable', () => {
    const ws = createDemoWorkspace('Demo');
    expect(migrateWorkspace(JSON.parse(JSON.stringify(ws))).ok).toBe(true);
    expect(searchWorkspace(ws, 'wire')[0]?.title).toBe('Wireframes for all pages');
    expect(Object.values(ws.projects).filter((p) => p.kind === 'my-tasks')).toHaveLength(Object.keys(ws.users).length);
  });

  it('rejects broken or too new data', () => {
    expect(migrateWorkspace(null).ok).toBe(false);
    expect(migrateWorkspace({ ...createWorkspace(), schema: 99 }).ok).toBe(false);
  });

  it('stores and loads through a backend; tasks get numbers', async () => {
    const backend = createMemoryBackend();
    const ws = createDemoWorkspace('Stored');
    await backend.workspaces.create(ws);
    const loaded = migrateWorkspace((await backend.workspaces.load(ws.id)).doc);
    expect(loaded.ok && loaded.value.name).toBe('Stored');
    expect(loaded.ok && Object.values(loaded.value.tasks).every((t) => typeof t.number === 'number')).toBe(true);
    expect((await backend.workspaces.list()).map((w) => w.id)).toContain(ws.id);
  });

  it('weekly recurrence on chosen weekdays finds the next one', () => {
    // 2026-12-01 is a Tuesday; next Thursday is 2026-12-03
    expect(nextOccurrence({ freq: 'weekly', interval: 1, weekdays: [4] }, '2026-12-01')).toBe('2026-12-03');
    expect(nextOccurrence({ freq: 'monthly', interval: 1 }, '2026-01-31')).toBe('2026-02-28');
  });
});

describe('demo data cleanup', () => {
  it('removes the old demo but keeps what the user made', async () => {
    const { removeDemoData, hasDemoData } = await import('@/workspace/cleanup');
    const ws = createDemoWorkspace('Old');
    const mine = Object.values(ws.projects).find((p) => p.name === 'Website Relaunch')!;
    // a project of the user's own, with a task
    ws.projects.own = { ...mine, id: 'own', name: 'My own', sectionIds: ['ownS'] };
    ws.sections.ownS = { id: 'ownS', projectId: 'own', name: 'S', taskIds: ['ownT'] };
    ws.tasks.ownT = {
      ...Object.values(ws.tasks)[0]!,
      id: 'ownT',
      name: 'Keep me',
      parentId: undefined,
      subtaskIds: [],
      memberships: [{ projectId: 'own', sectionId: 'ownS' }],
    };
    expect(removeDemoData(ws)).toBe(true);
    expect(hasDemoData(ws)).toBe(false);
    expect(
      Object.values(ws.projects)
        .filter((p) => p.kind === 'project')
        .map((p) => p.name),
    ).toEqual(['My own']);
    expect(Object.values(ws.tasks).map((t) => t.name)).toEqual(['Keep me']);
    expect(Object.keys(ws.users)).toEqual([ws.meId]);
    expect(Object.keys(ws.goals).length + Object.keys(ws.portfolios).length + Object.keys(ws.pages).length).toBe(0);
    expect(removeDemoData(ws)).toBe(false);
  });
});
