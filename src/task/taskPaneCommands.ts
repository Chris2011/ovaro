import { computed, shallowRef } from 'vue';
import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import type { useSettings } from '@/settings/settingsStore';
import { AppError } from '@/shared/errors';
import type { WorkspaceStore } from '@/workspace/workspaceStore';

const isWriting = () => {
  const el = document.activeElement;
  return el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};

/** The quick-add dialog (Tab+Q). */
export const quickAddOpen = shallowRef(false);
/** The task pane fills the page (Tab+X). */
export const paneFullscreen = shallowRef(false);

/**
 * Opening and closing the task pane (`?task=<id>` in the URL, so a task can be linked and the back button closes it),
 * and the shortcuts that act on the open task – the reference app's Tab chords.
 */
export function registerTaskPaneCommands(
  commands: CommandRegistry,
  router: Router,
  store: WorkspaceStore,
  settings: ReturnType<typeof useSettings>,
): void {
  const openId = computed(() => {
    const id = router.currentRoute.value.query.task;
    return typeof id === 'string' && store.ws.tasks[id] ? id : undefined;
  });
  const hasTask = () => !!openId.value;
  const onTask = (id: string, title: string, keybinding: string | string[], run: (taskId: string) => unknown) =>
    commands.register({ id, title, category: 'task', keybinding, when: hasTask, remote: false, run: () => run(openId.value!) });

  commands.register({
    id: 'task.open',
    title: 'commands.taskOpen',
    palette: false,
    readOnly: true,
    description: 'Opens a task in the details pane.',
    params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: string }) => {
      if (!store.ws.tasks[p.id]) {
        throw new AppError('tasks.notFound', 'Task not found', { id: p.id });
      }
      await router.push({ query: { ...router.currentRoute.value.query, task: p.id } });
    },
  });
  commands.register({
    id: 'task.close',
    title: 'commands.taskClose',
    // also when the task is gone already: deleting it closes its pane
    when: () => !!router.currentRoute.value.query.task,
    palette: false,
    remote: false,
    run: async () => {
      paneFullscreen.value = false;
      const { task: _task, ...query } = router.currentRoute.value.query;
      await router.push({ query });
    },
  });
  commands.register({
    id: 'task.escape',
    title: 'commands.taskClose',
    category: 'task',
    keybinding: 'Escape',
    // Escape closes an open dialog or picker first.
    when: () => hasTask() && !document.querySelector('dialog[open], [role="dialog"].fixed'),
    palette: false,
    remote: false,
    run: () => commands.execute('task.close'),
  });
  commands.register({
    id: 'task.quickAdd',
    title: 'commands.quickAdd',
    category: 'task',
    keybinding: 'Tab+Q',
    remote: false,
    run: () => {
      quickAddOpen.value = true;
    },
  });
  onTask('task.toggleFullscreen', 'commands.taskFullscreen', 'Tab+X', () => (paneFullscreen.value = !paneFullscreen.value));
  // only when turned on in Settings, and never while writing (Ctrl+Enter sends a comment there)
  commands.register({
    id: 'task.completeOpen',
    title: 'commands.taskCompleteOpen',
    category: 'task',
    keybinding: 'Mod+Enter',
    when: () => hasTask() && settings.completeShortcut && !isWriting(),
    remote: false,
    run: () => commands.execute('task.complete', { id: openId.value! }),
  });
  onTask('task.assignToMe', 'commands.assignToMe', 'Tab+M', (id) => commands.execute('task.update', { id, assigneeId: store.ws.meId }));
  onTask('task.likeOpen', 'commands.likeOpen', 'Tab+L', (id) => commands.execute('task.like', { id }));
  onTask('task.followOpen', 'commands.followOpen', 'Tab+F', (id) => commands.execute('task.follow', { id }));
  onTask('task.deleteOpen', 'commands.deleteOpen', 'Tab+Delete', (id) => commands.execute('task.askDelete', { ids: [id] }));
  onTask('task.duplicateOpen', 'commands.duplicateOpen', 'Tab+Shift+D', async (id) => {
    const r = await commands.execute<string>('task.duplicate', { id });
    if (r.ok) {
      await commands.execute('task.open', { id: r.value });
    }
  });
  onTask('task.copyLink', 'commands.copyLink', 'Tab+Shift+L', (id) =>
    navigator.clipboard?.writeText(`${location.origin}${router.resolve({ query: { task: id } }).href}`),
  );
  // Focus moves into the pane's fields (the pane listens for this event).
  for (const [field, key] of [
    ['assignee', 'Tab+A'],
    ['due', 'Tab+D'],
    ['tags', 'Tab+T'],
    ['projects', 'Tab+P'],
    ['subtasks', 'Tab+S'],
    ['comment', 'Tab+C'],
    ['description', 'Tab+E'],
  ] as const) {
    onTask(`task.focus.${field}`, `commands.focus.${field}`, key, () =>
      window.dispatchEvent(new CustomEvent('ovaro:focus-field', { detail: field })),
    );
  }
}
