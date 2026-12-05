import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { registerProjectCommands } from '@/workspace/projectCommands';
import { createWorkspace } from '@/workspace/schema';
import type { WorkspaceSession } from '@/workspace/startWorkspace';
import { heightOf, levelOf } from '@/workspace/subtaskDepth';
import { registerTaskCommands } from '@/workspace/taskCommands';
import { registerWorkspaceCommands } from '@/workspace/workspaceCommands';
import { createWorkspaceHistory, useWorkspaceStore } from '@/workspace/workspaceStore';

function setup() {
  setActivePinia(createPinia());
  const store = useWorkspaceStore();
  store.ws = createWorkspace('Test');
  const history = createWorkspaceHistory(store);
  const commands = new CommandRegistry((label, fn) => history.transact(label, fn));
  registerWorkspaceCommands(commands, { store, history } as unknown as WorkspaceSession);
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

describe('subtask levels', () => {
  let s: ReturnType<typeof setup>;
  /** A chain top → L1 → L2 → … → L<n>, returned top first. */
  const chain = async (n: number): Promise<string[]> => {
    const pid = await s.run<string>('project.create', { name: 'P' });
    const ids = [await s.run<string>('task.create', { name: 'top', projectId: pid })];
    for (let i = 1; i <= n; i++) {
      ids.push(await s.run<string>('task.create', { name: `L${i}`, parentId: ids[i - 1] }));
    }
    return ids;
  };
  const names = (ids: string[]) => ids.map((id) => s.store.ws.tasks[id]!.name);
  beforeEach(() => {
    s = setup();
  });

  it('allows 10 levels by default and refuses the 11th', async () => {
    const ids = await chain(10);
    expect(levelOf(s.store.ws, s.store.ws.tasks[ids[10]!]!)).toBe(10);
    expect(heightOf(s.store.ws, s.store.ws.tasks[ids[0]!]!)).toBe(10);
    await expect(s.run('task.create', { name: 'L11', parentId: ids[10] })).rejects.toMatchObject({ code: 'task.tooDeep' });
  });

  it('refuses to move a subtree below the limit', async () => {
    const ids = await chain(8);
    const other = await s.run<string>('task.create', {
      name: 'other',
      projectId: Object.keys(s.store.ws.projects).find((id) => s.store.ws.projects[id]!.kind === 'project'),
    });
    const kid = await s.run<string>('task.create', { name: 'kid', parentId: other });
    await s.run('task.create', { name: 'grandkid', parentId: kid });
    // L8 is on level 8; kid with its one level below would end on 9 and 10: fine; under L9 it would not be
    await s.run('task.setParent', { id: kid, parentId: ids[8] });
    const l9 = await s.run<string>('task.create', { name: 'L9', parentId: ids[8] });
    await expect(s.run('task.setParent', { id: kid, parentId: l9 })).rejects.toMatchObject({ code: 'task.tooDeep' });
  });

  it('lowering the limit moves deeper subtasks up in order, deletes nothing, one undo step', async () => {
    const ids = await chain(6);
    const count = Object.keys(s.store.ws.tasks).length;
    const sibling = await s.run<string>('task.create', { name: 'L3b', parentId: ids[2] });
    const r = await s.run<{ moved: number }>('workspace.setSubtaskDepth', { depth: 3 });
    expect(r.moved).toBe(3);
    expect(Object.keys(s.store.ws.tasks)).toHaveLength(count + 1);
    // L4, L5, L6 now sit on level 3 under L2, right after L3; the earlier sibling L3b follows them
    expect(names(s.store.ws.tasks[ids[2]!]!.subtaskIds)).toEqual(['L3', 'L4', 'L5', 'L6', 'L3b']);
    expect(s.store.ws.tasks[ids[3]!]!.subtaskIds).toEqual([]);
    expect(Object.values(s.store.ws.tasks).every((t) => levelOf(s.store.ws, t) <= 3)).toBe(true);
    expect(s.store.ws.tasks[sibling]!.parentId).toBe(ids[2]);

    s.history.undo();
    expect(names(s.store.ws.tasks[ids[2]!]!.subtaskIds)).toEqual(['L3', 'L3b']);
    expect(s.store.ws.settings?.subtaskDepth).toBeUndefined();
  });

  it('refuses a limit outside 1–50', async () => {
    await expect(s.run('workspace.setSubtaskDepth', { depth: 0 })).rejects.toMatchObject({ code: 'workspace.badSubtaskDepth' });
    await expect(s.run('workspace.setSubtaskDepth', { depth: 2.5 })).rejects.toMatchObject({ code: 'workspace.badSubtaskDepth' });
  });
});
