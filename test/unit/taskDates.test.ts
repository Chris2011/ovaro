import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { outsideParent } from '@/workspace/queries';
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
  return { store, history, run };
}

describe('task dates: rollup and shift', () => {
  it('spans all levels and completed subtasks, flags subtasks outside the parent, undoes in one step', async () => {
    const { store, history, run } = setup();
    const p = await run<string>('project.create', { name: 'P' });
    const parent = await run<string>('task.create', { name: 'parent', projectId: p, dueOn: '2026-12-05' });
    const a = await run<string>('task.create', { name: 'a', parentId: parent, startOn: '2026-12-03', dueOn: '2026-12-08' });
    const b = await run<string>('task.create', { name: 'b', parentId: a, dueOn: '2026-12-01' });
    const c = await run<string>('task.create', { name: 'c', parentId: parent, dueOn: '2026-12-20' });
    await run('task.complete', { id: c });
    const ws = () => store.ws;
    expect(outsideParent(ws(), ws().tasks[a]!)).toBe(true);
    expect(outsideParent(ws(), ws().tasks[b]!)).toBe(true);

    expect(await run('task.rollupDates', { id: parent })).toEqual({ startOn: '2026-12-01', dueOn: '2026-12-20' });
    expect(ws().tasks[parent]).toMatchObject({ startOn: '2026-12-01', dueOn: '2026-12-20' });
    expect(outsideParent(ws(), ws().tasks[a]!)).toBe(false);

    history.undo();
    expect([ws().tasks[parent]!.startOn, ws().tasks[parent]!.dueOn]).toEqual([undefined, '2026-12-05']);
  });

  it('task.shift moves the waiting tasks along in one undo step and refuses bad dates', async () => {
    const { store, history, run } = setup();
    const a = await run<string>('task.create', { name: 'a', startOn: '2026-12-01', dueOn: '2026-12-02' });
    const b = await run<string>('task.create', { name: 'b', startOn: '2026-12-03', dueOn: '2026-12-04' });
    await run('task.addDependency', { id: b, blockedById: a });
    expect(await run('task.shift', { id: a, dueOn: '2026-12-05' })).toEqual([a, b]);
    expect(store.ws.tasks[b]).toMatchObject({ startOn: '2026-12-06', dueOn: '2026-12-07' });
    history.undo();
    expect(store.ws.tasks[b]).toMatchObject({ startOn: '2026-12-03', dueOn: '2026-12-04' });
    expect(store.ws.tasks[a]!.dueOn).toBe('2026-12-02');
    await expect(run('task.shift', { id: a, startOn: '2026-12-09' })).rejects.toMatchObject({ code: 'task.startAfterDue' });
    await expect(run('task.shift', { id: a, dueOn: '5.12.2026' })).rejects.toMatchObject({ code: 'command.failed' });
  });

  it('refuses a task whose subtasks have no dates', async () => {
    const { run } = setup();
    const parent = await run<string>('task.create', { name: 'parent' });
    await run('task.create', { name: 'a', parentId: parent });
    await expect(run('task.rollupDates', { id: parent })).rejects.toMatchObject({ code: 'task.noSubtaskDates' });
  });
});
