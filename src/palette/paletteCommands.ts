import type { Ref } from 'vue';
import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import type { WorkspaceStore } from '@/workspace/workspaceStore';

/**
 * Opens and closes the command bar (`Mod+K` for everything, `Mod+Shift+P` / `Tab+K` with the command prefix,
 * `Tab+/` to search, `Mod+Shift+O` / `Tab+G` for projects), plus the two actions its rows use: go to a page, create a task from the typed text.
 */
export function registerPaletteCommands(
  commands: CommandRegistry,
  paletteOpen: Ref<boolean>,
  paletteQuery: Ref<string>,
  router: Router,
  store: WorkspaceStore,
): void {
  const open = (query: string) => {
    paletteQuery.value = query;
    paletteOpen.value = !paletteOpen.value;
  };
  commands.register({
    id: 'app.palette',
    title: 'commands.palette',
    category: 'app',
    keybinding: 'Mod+K',
    palette: false,
    run: () => open(''),
  });
  commands.register({
    id: 'app.commands',
    title: 'commands.commandList',
    category: 'app',
    keybinding: ['Mod+Shift+P', 'Tab+K'],
    palette: false,
    run: () => open('> '),
  });
  commands.register({
    id: 'app.search',
    title: 'commands.search',
    category: 'app',
    keybinding: 'Tab+/',
    palette: false,
    run: () => open(''),
  });
  commands.register({
    id: 'app.searchProjects',
    title: 'commands.searchProjects',
    category: 'app',
    keybinding: ['Mod+Shift+O', 'Tab+G'],
    palette: false,
    run: () => open('# '),
  });
  commands.register({
    id: 'palette.go',
    title: 'commands.go',
    palette: false,
    remote: false,
    params: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    run: (p: { path: string }) => router.push(p.path),
  });
  commands.register({
    id: 'palette.createTask',
    title: 'commands.taskCreate',
    palette: false,
    remote: false,
    params: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
    run: async (p: { name: string }) => {
      // On a project page the task goes there, elsewhere into My tasks.
      const route = router.currentRoute.value;
      const projectId = route.name === 'project' ? String(route.params.id) : undefined;
      const r = await commands.execute<string>('task.create', {
        name: p.name,
        projectId,
        assigneeId: projectId ? undefined : store.ws.meId,
      });
      if (r.ok) {
        await commands.execute('task.open', { id: r.value });
      }
    },
  });
}
