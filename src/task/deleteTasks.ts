import { useTimeoutFn } from '@vueuse/core';
import { shallowRef } from 'vue';
import type { Router } from 'vue-router';
import type { History } from '@/commands/history';
import { restoreRemoved, type Patch } from '@/commands/patches';
import type { CommandRegistry } from '@/commands/registry';
import type { useSettings } from '@/settings/settingsStore';
import { AppError } from '@/shared/errors';
import { toast } from '@/toast/toasts';
import type { Id, Workspace } from '@/workspace/types';
import type { WorkspaceStore } from '@/workspace/workspaceStore';

/** How long a deleted task or project can be brought back. */
export const RESTORE_MS = 30_000;

/** The delete dialog's question: which tasks, and what to do with the answer. Nothing: no dialog. */
export const deleteQuestion = shallowRef<{ ids: Id[]; answer: (yes: boolean) => void }>();

/** The question before a project is deleted; `original`: delete it in the app it syncs with too. */
export const projectDeleteQuestion = shallowRef<{ id: Id; answer: (r: { yes: boolean; original: boolean }) => void }>();

/** Deleted tasks that can still be brought back, with what their deletion removed. */
const restorable = new Map<Id, { workspaceId: Id; patches: Patch[] }>();

/** Whether a deleted task may still come back – a sync waits that long before it deletes the original. */
export const isRestorable = (id: Id): boolean => restorable.has(id);

/**
 * Deleting tasks as the user does it: a dialog asks first (until "Don't ask again"), then a message offers to bring
 * the tasks back for 30 seconds. After that they are gone for good, for Undo too. `task.delete` itself asks nothing.
 */
export function registerDeleteCommands(
  commands: CommandRegistry,
  store: WorkspaceStore,
  history: History<Workspace>,
  settings: ReturnType<typeof useSettings>,
  router: Router,
): void {
  /** Runs a delete command and keeps what it removed (tasks and projects) restorable for 30 seconds. */
  async function removeRestorable(command: string, params: unknown): Promise<Id[]> {
    const workspaceId = store.ws.id;
    const patches: Patch[] = [];
    const sub = history.committed.on((p) => patches.push(...p));
    const r = await commands.execute(command, params);
    sub.dispose();
    if (!r.ok) {
      throw r.error;
    }
    const step = history.lastStep;
    const gone = patches
      .filter((p) => (p.path[0] === 'tasks' || p.path[0] === 'projects') && p.path.length === 2 && p.after === undefined)
      .map((p) => p.path[1]!);
    gone.forEach((id) => restorable.set(id, { workspaceId, patches }));
    useTimeoutFn(() => {
      gone.forEach((id) => restorable.delete(id));
      if (step && !gone.some((id) => store.ws.tasks[id] || store.ws.projects[id])) {
        history.forget(step);
      }
    }, RESTORE_MS);
    return gone;
  }

  async function remove(ids: Id[]): Promise<void> {
    const name = store.ws.tasks[ids[0] ?? '']?.name;
    const gone = await removeRestorable('task.bulkDelete', { ids });
    if (!gone.length) {
      return;
    }
    if (gone.includes(String(router.currentRoute.value.query.task))) {
      await commands.execute('task.close');
    }
    toast({
      kind: 'info',
      text: ids.length === 1 ? 'toast.taskDeleted' : 'toast.tasksDeleted',
      params: { name: name || '…', n: ids.length },
      action: { label: 'toast.restore', run: () => commands.execute('task.restore', { id: gone[0] }) },
      timeoutMs: RESTORE_MS,
    });
  }

  const restore = (id: Id, code: string) => {
    const deletion = restorable.get(id);
    if (!deletion || deletion.workspaceId !== store.ws.id) {
      throw new AppError(code, 'It is gone for good', { id });
    }
    restoreRemoved(store.ws, deletion.patches);
  };

  commands.register({
    id: 'task.askDelete',
    title: 'commands.taskDelete',
    palette: false,
    remote: false,
    description: 'Deletes tasks after asking the user (unless they turned that off). True when they were deleted.',
    params: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
    run: async (p: { ids: Id[] }): Promise<boolean> => {
      deleteQuestion.value?.answer(false);
      const yes = !settings.confirmDelete || (await new Promise<boolean>((answer) => (deleteQuestion.value = { ids: p.ids, answer })));
      if (yes) {
        await remove(p.ids);
      }
      return yes;
    },
  });
  commands.register({
    id: 'task.restore',
    title: 'commands.taskRestore',
    palette: false,
    remote: false,
    undoable: true,
    description: 'Brings back a task deleted less than 30 seconds ago (with everything deleted along with it).',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: (p: { id: Id }) => restore(p.id, 'task.gone'),
  });
  commands.register({
    id: 'project.remove',
    title: 'commands.projectDelete',
    palette: false,
    remote: false,
    description:
      'Deletes a project as the user does it: a dialog asks first (and whether it goes in the app it syncs with too), then a message offers to bring it back for 30 seconds. True when it was deleted.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: Id }): Promise<boolean> => {
      const name = store.ws.projects[p.id]?.name;
      projectDeleteQuestion.value?.answer({ yes: false, original: false });
      const { yes, original } = await new Promise<{ yes: boolean; original: boolean }>(
        (answer) => (projectDeleteQuestion.value = { id: p.id, answer }),
      );
      if (!yes) {
        return false;
      }
      await removeRestorable('project.delete', { id: p.id, original });
      toast({
        kind: 'info',
        text: 'toast.projectDeleted',
        params: { name: name || '…' },
        action: { label: 'toast.restore', run: () => commands.execute('project.restore', { id: p.id }) },
        timeoutMs: RESTORE_MS,
      });
      return true;
    },
  });
  commands.register({
    id: 'project.restore',
    title: 'commands.projectRestore',
    palette: false,
    remote: false,
    undoable: true,
    description: 'Brings back a project deleted less than 30 seconds ago, with its sections and tasks.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: (p: { id: Id }) => restore(p.id, 'project.gone'),
  });
}
