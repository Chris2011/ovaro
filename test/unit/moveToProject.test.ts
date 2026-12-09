import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { startCompletionToast } from '@/task/completionToast';
import { runToastExtra, toasts } from '@/toast/toasts';
import { registerProjectCommands } from '@/workspace/projectCommands';
import { createWorkspace } from '@/workspace/schema';
import { registerTaskCommands } from '@/workspace/taskCommands';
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

describe('moving tasks to another project', () => {
  it('moves several tasks, subtasks become top-level, other homes stay unless all are left; undo brings them back', async () => {
    const { store, history, run } = setup();
    const a = await run<string>('project.create', { name: 'A' });
    const b = await run<string>('project.create', { name: 'B' });
    const c = await run<string>('project.create', { name: 'C' });
    const one = await run<string>('task.create', { name: 'one', projectId: a });
    const sub = await run<string>('task.create', { name: 'sub', parentId: one });
    await run('task.addToProject', { id: one, projectId: c });
    const ws = () => store.ws;
    const sectionOf = (pid: string) => ws().sections[ws().projects[pid]!.sectionIds[0]!]!;

    await run('task.moveToProject', { ids: [one, sub], projectId: b, fromProjectId: a });
    expect(
      ws()
        .tasks[one]!.memberships.map((m) => m.projectId)
        .sort(),
    ).toEqual([b, c].sort());
    expect(sectionOf(a).taskIds).toEqual([]);
    expect(sectionOf(b).taskIds).toEqual([one, sub]);
    expect(ws().tasks[sub]!.parentId).toBeUndefined();
    expect(ws().tasks[one]!.subtaskIds).toEqual([]);

    // without a source project it leaves all others
    await run('task.moveToProject', { ids: [one], projectId: a });
    expect(ws().tasks[one]!.memberships.map((m) => m.projectId)).toEqual([a]);

    history.undo();
    history.undo();
    expect(ws().tasks[sub]!.parentId).toBe(one);
    expect(sectionOf(a).taskIds).toEqual([one]);
  });

  it('refuses a target that is not a project section', async () => {
    const { store, run } = setup();
    const a = await run<string>('project.create', { name: 'A' });
    const b = await run<string>('project.create', { name: 'B' });
    const one = await run<string>('task.create', { name: 'one', projectId: a });
    const foreign = store.ws.projects[a]!.sectionIds[0];
    await expect(run('task.moveToProject', { ids: [one], projectId: b, sectionId: foreign })).rejects.toMatchObject({
      code: 'task.badTarget',
    });
  });
});

describe('completion toast', () => {
  it('shows one toast per command whose action brings the tasks back', async () => {
    const { store, commands, run } = setup();
    startCompletionToast(commands, store);
    const a = await run<string>('project.create', { name: 'A' });
    const ids = [
      await run<string>('task.create', { name: 'one', projectId: a }),
      await run<string>('task.create', { name: 'two', projectId: a }),
    ];
    toasts.splice(0);
    await run('task.bulkUpdate', { ids, changes: { completed: true } });
    await Promise.resolve();
    expect(toasts.map((t) => [t.text, t.params?.n])).toEqual([['toast.tasksCompleted', 2]]);
    await toasts[0]!.action!.run();
    expect(ids.map((id) => store.ws.tasks[id]!.completed)).toEqual([false, false]);
  });

  it('offers to complete the open subtasks of a completed task, at every depth, in one undo step', async () => {
    const { store, history, commands, run } = setup();
    startCompletionToast(commands, store);
    const a = await run<string>('project.create', { name: 'A' });
    const parent = await run<string>('task.create', { name: 'parent', projectId: a });
    const sub = await run<string>('task.create', { name: 'sub', parentId: parent });
    const deep = await run<string>('task.create', { name: 'deep', parentId: sub });
    const done = await run<string>('task.create', { name: 'done', parentId: parent });
    await run('task.complete', { id: done, completed: true });
    await Promise.resolve();
    toasts.splice(0);
    await run('task.complete', { id: parent, completed: true });
    await Promise.resolve();
    // the listener of the test above still runs (other store): take the newest toast
    const shown = toasts.at(-1)!;
    expect(shown.extra?.params).toEqual({ n: 2 });
    runToastExtra(shown.id);
    await Promise.resolve();
    expect([sub, deep].map((id) => store.ws.tasks[id]!.completed)).toEqual([true, true]);
    // the toast stays to bring the parent back; only the extra button went
    expect(shown.extra).toBeUndefined();
    history.undo();
    expect([parent, sub, deep].map((id) => store.ws.tasks[id]!.completed)).toEqual([true, false, false]);
  });
});

describe('moving between projects in the split view', () => {
  it('puts a moved task at an index of the target section', async () => {
    const { store, run } = setup();
    const a = await run<string>('project.create', { name: 'A' });
    const b = await run<string>('project.create', { name: 'B' });
    const x = await run<string>('task.create', { name: 'x', projectId: a });
    const first = await run<string>('task.create', { name: 'first', projectId: b });
    const second = await run<string>('task.create', { name: 'second', projectId: b });
    const target = store.ws.projects[b]!.sectionIds[0]!;
    await run('task.moveToProject', { ids: [x], projectId: b, sectionId: target, fromProjectId: a, index: 1 });
    expect(store.ws.sections[target]!.taskIds).toEqual([first, x, second]);
  });

  it('moves a section with its tasks to another project; undo brings it back', async () => {
    const { store, history, run } = setup();
    const a = await run<string>('project.create', { name: 'A', sections: ['Keep', 'Move'] });
    const b = await run<string>('project.create', { name: 'B' });
    const ws = () => store.ws;
    const [keep, move] = ws().projects[a]!.sectionIds as [string, string];
    const one = await run<string>('task.create', { name: 'one', sectionId: move });
    const both = await run<string>('task.create', { name: 'both', sectionId: move });
    await run('task.addToProject', { id: both, projectId: b });

    await run('section.moveToProject', { id: move, projectId: b, index: 0 });
    expect(ws().projects[a]!.sectionIds).toEqual([keep]);
    expect(ws().projects[b]!.sectionIds[0]).toBe(move);
    expect(ws().sections[move]!.projectId).toBe(b);
    expect(ws().tasks[one]!.memberships).toEqual([{ projectId: b, sectionId: move }]);
    // a task that was in B already stays where it was there
    expect(ws().sections[move]!.taskIds).toEqual([one]);
    expect(ws().tasks[both]!.memberships.map((m) => m.projectId)).toEqual([b]);

    history.undo();
    expect(ws().projects[a]!.sectionIds).toEqual([keep, move]);
    expect(ws().sections[move]!.taskIds).toEqual([one, both]);
    expect(ws().tasks[one]!.memberships).toEqual([{ projectId: a, sectionId: move }]);
  });

  it('keeps the last section of a project and reorders within one project', async () => {
    const { store, run, commands } = setup();
    const a = await run<string>('project.create', { name: 'A', sections: ['One', 'Two'] });
    const b = await run<string>('project.create', { name: 'B' });
    const [one, two] = store.ws.projects[a]!.sectionIds as [string, string];
    await run('section.moveToProject', { id: two, projectId: a, index: 0 });
    expect(store.ws.projects[a]!.sectionIds).toEqual([two, one]);
    await run('section.moveToProject', { id: two, projectId: b });
    const r = await commands.execute('section.moveToProject', { id: one, projectId: b });
    expect(r.ok ? undefined : r.error.code).toBe('section.last');
  });
});
