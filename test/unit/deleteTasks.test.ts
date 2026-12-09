import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { CommandRegistry } from '@/commands/registry';
import { useSettings } from '@/settings/settingsStore';
import { deleteQuestion, isRestorable, registerDeleteCommands, RESTORE_MS } from '@/task/deleteTasks';
import { toasts } from '@/toast/toasts';
import { registerProjectCommands } from '@/workspace/projectCommands';
import { createWorkspace } from '@/workspace/schema';
import { registerTaskCommands } from '@/workspace/taskCommands';
import { createWorkspaceHistory, useWorkspaceStore } from '@/workspace/workspaceStore';

/** Deleting a task: a question first, 30 seconds to bring it back, then gone for good. */
describe('deleting tasks', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    toasts.splice(0);
    deleteQuestion.value = undefined;
  });

  async function setup() {
    setActivePinia(createPinia());
    const store = useWorkspaceStore();
    const settings = useSettings();
    store.ws = createWorkspace('Test');
    const history = createWorkspaceHistory(store);
    const commands = new CommandRegistry((label, fn) => history.transact(label, fn));
    registerTaskCommands(commands, store);
    registerProjectCommands(commands, store);
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }] });
    registerDeleteCommands(commands, store, history, settings, router);
    const run = async <R = unknown>(id: string, params?: unknown): Promise<R> => {
      const r = await commands.execute<R>(id, params);
      if (!r.ok) {
        throw r.error;
      }
      return r.value;
    };
    const projectId = await run<string>('project.create', { name: 'P' });
    const ids: string[] = [];
    for (const name of ['a', 'b', 'c']) {
      ids.push(await run<string>('task.create', { name, projectId }));
    }
    const sub = await run<string>('task.create', { name: 'sub', parentId: ids[1] });
    const section = () => store.ws.sections[store.ws.projects[projectId]!.sectionIds[0]!]!;
    return { store, settings, history, commands, run, ids: ids as [string, string, string], sub, section };
  }

  it('asks first; no keeps the task, yes deletes it with its subtasks', async () => {
    const { store, run, ids, sub } = await setup();
    const no = run<boolean>('task.askDelete', { ids: [ids[1]] });
    expect(deleteQuestion.value?.ids).toEqual([ids[1]]);
    deleteQuestion.value?.answer(false);
    expect(await no).toBe(false);
    expect(store.ws.tasks[ids[1]]).toBeDefined();

    const yes = run<boolean>('task.askDelete', { ids: [ids[1]] });
    deleteQuestion.value?.answer(true);
    expect(await yes).toBe(true);
    expect(store.ws.tasks[ids[1]]).toBeUndefined();
    expect(store.ws.tasks[sub]).toBeUndefined();
  });

  it('comes back within 30 seconds, in its place, and keeps what changed meanwhile', async () => {
    const { store, settings, run, ids, sub, section } = await setup();
    settings.confirmDelete = false;
    await run('task.askDelete', { ids: [ids[1]] });
    expect(isRestorable(ids[1])).toBe(true);
    // another task is deleted and one renamed before it is brought back
    await run('task.askDelete', { ids: [ids[0]] });
    await run('task.update', { id: ids[2], name: 'renamed' });
    vi.advanceTimersByTime(RESTORE_MS - 1000);
    await toasts[0]!.action!.run();
    expect(section().taskIds).toEqual([ids[1], ids[2]]);
    expect(store.ws.tasks[ids[1]]!.subtaskIds).toEqual([sub]);
    expect(store.ws.tasks[sub]?.name).toBe('sub');
    expect(store.ws.tasks[ids[2]]!.name).toBe('renamed');
    expect(store.ws.tasks[ids[0]]).toBeUndefined();
  });

  it('is gone for good after 30 seconds, for Undo too; later steps can still be undone', async () => {
    const { store, settings, history, commands, run, ids } = await setup();
    settings.confirmDelete = false;
    await run('task.askDelete', { ids: [ids[1]] });
    await run('task.update', { id: ids[2], name: 'renamed' });
    vi.advanceTimersByTime(RESTORE_MS + 1);
    expect(isRestorable(ids[1])).toBe(false);
    const r = await commands.execute('task.restore', { id: ids[1] });
    expect(r.ok ? undefined : r.error.code).toBe('task.gone');
    history.undo();
    expect(store.ws.tasks[ids[2]]!.name).toBe('c');
    expect(history.canUndo).toBe(false);
    expect(store.ws.tasks[ids[1]]).toBeUndefined();
  });

  it('a task brought back with Undo stays undoable and stays there', async () => {
    const { store, settings, history, run, ids } = await setup();
    settings.confirmDelete = false;
    await run('task.askDelete', { ids: [ids[1]] });
    history.undo();
    vi.advanceTimersByTime(RESTORE_MS + 1);
    expect(store.ws.tasks[ids[1]]).toBeDefined();
    expect(history.canUndo).toBe(true);
  });
});
