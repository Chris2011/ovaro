import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { splitPastedLines } from '@/shared/ui/pastedLines';
import { registerProjectCommands } from '@/workspace/projectCommands';
import { createWorkspace } from '@/workspace/schema';
import { registerTaskCommands } from '@/workspace/taskCommands';
import { createWorkspaceHistory, useWorkspaceStore } from '@/workspace/workspaceStore';

describe('pasting several lines', () => {
  it('splits pasted text into lines without blanks and list markers', () => {
    expect(splitPastedLines('Buy milk\r\n\n  - Call Bo \n* Pay rent\n• Book flight\n2) Pack\n3. Go\n[x] Done\n[ ] Open')).toEqual([
      'Buy milk',
      'Call Bo',
      'Pay rent',
      'Book flight',
      'Pack',
      'Go',
      'Done',
      'Open',
    ]);
    expect(splitPastedLines('one line')).toEqual(['one line']);
    expect(splitPastedLines('-5 °C outside')).toEqual(['-5 °C outside']);
  });

  it('creates the lines as tasks in their order after a task, in one undo step', async () => {
    setActivePinia(createPinia());
    const store = useWorkspaceStore();
    store.ws = createWorkspace('Test');
    const history = createWorkspaceHistory(store);
    const commands = new CommandRegistry((label, fn) => history.transact(label, fn));
    registerTaskCommands(commands, store);
    registerProjectCommands(commands, store);
    const run = async <R>(id: string, params: unknown) => {
      const r = await commands.execute<R>(id, params);
      if (!r.ok) {
        throw r.error;
      }
      return r.value;
    };
    const project = await run<string>('project.create', { name: 'P' });
    const first = await run<string>('task.create', { name: 'first', projectId: project });
    const last = await run<string>('task.create', { name: 'last', projectId: project, afterId: first });
    await run('task.createMany', { names: ['a', 'b', 'c'], afterId: first, projectId: project });
    const section = store.ws.sections[store.ws.projects[project]!.sectionIds[0]!]!;
    expect(section.taskIds.map((id) => store.ws.tasks[id]!.name)).toEqual(['first', 'a', 'b', 'c', 'last']);

    const ids = await run<string[]>('task.createMany', { names: ['x', 'y'], parentId: last });
    expect(store.ws.tasks[last]!.subtaskIds).toEqual(ids);

    history.undo();
    history.undo();
    expect(section.taskIds).toEqual([first, last]);
  });
});
