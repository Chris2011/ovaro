import { shallowRef } from 'vue';
import type { Router } from 'vue-router';
import type { CommandRegistry } from '@/commands/registry';
import { AppError } from '@/shared/errors';
import type { WorkspaceStore } from '@/workspace/workspaceStore';

/** The "New project" dialog. */
export const newProjectOpen = shallowRef(false);

/** Opening projects and the new-project dialog. */
export function registerProjectPageCommands(commands: CommandRegistry, router: Router, store: WorkspaceStore): void {
  commands.register({
    id: 'project.open',
    title: 'commands.projectOpen',
    palette: false,
    readOnly: true,
    description: 'Opens a project, optionally on a tab (list, board, timeline, calendar …).',
    params: { type: 'object', properties: { id: { type: 'string' }, view: { type: 'string' } }, required: ['id'] },
    run: async (p: { id: string; view?: string }) => {
      if (!store.ws.projects[p.id]) {
        throw new AppError('projects.notFound', 'Project not found', { id: p.id });
      }
      await router.push(`/projects/${p.id}${p.view ? `/${p.view}` : ''}`);
    },
  });
  commands.register({
    id: 'project.new',
    title: 'commands.projectNew',
    category: 'project',
    remote: false,
    run: () => {
      newProjectOpen.value = true;
    },
  });
}
