import type { CommandRegistry } from '@/commands/registry';
import { toast } from '@/toast/toasts';
import { domainEvents } from '@/workspace/events';
import type { WorkspaceStore } from '@/workspace/workspaceStore';

/** The open subtasks of a task, at every depth. */
function openSubtasks(store: WorkspaceStore, id: string): string[] {
  return (store.ws.tasks[id]?.subtaskIds ?? []).flatMap((sub) => [
    ...(store.ws.tasks[sub] && !store.ws.tasks[sub].completed ? [sub] : []),
    ...openSubtasks(store, sub),
  ]);
}

/**
 * A completed task leaves the list (it shows open tasks), so a toast says which one went and brings it back with one
 * click within 30 seconds. Completions of one command (a bulk edit) share one toast. A single task with open subtasks
 * gets a second button that completes them too (one undo step).
 */
export function startCompletionToast(commands: CommandRegistry, store: WorkspaceStore): void {
  let done: string[] = [];
  domainEvents.on((event) => {
    if (event.type !== 'task.completed' || !event.completed) {
      return;
    }
    if (!done.length) {
      queueMicrotask(() => {
        const ids = done;
        done = [];
        const open = ids.length === 1 ? openSubtasks(store, ids[0]!) : [];
        toast({
          kind: 'success',
          text: ids.length === 1 ? 'toast.taskCompleted' : 'toast.tasksCompleted',
          params: { name: store.ws.tasks[ids[0]!]?.name || '…', n: ids.length },
          action: {
            label: 'toast.restore',
            run: () => commands.execute('task.bulkUpdate', { ids, changes: { completed: false } }),
          },
          extra: open.length
            ? {
                label: 'toast.completeSubtasks',
                params: { n: open.length },
                run: () => commands.execute('task.bulkUpdate', { ids: open, changes: { completed: true } }),
              }
            : undefined,
          timeoutMs: 30_000,
        });
      });
    }
    done.push(event.taskId);
  });
}
