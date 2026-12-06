import { AppError, newId, queries, type PluginContext } from '@/plugin-api';

/** The Gantt's own undoable command: save a baseline. */
export function registerGanttCommands(ctx: PluginContext): void {
  const workspace = () => ctx.services.get('workspace');
  ctx.commands.register({
    id: 'view-gantt.saveBaseline',
    title: 'view-gantt.commands.saveBaseline',
    palette: false,
    undoable: true,
    description: 'Saves the start and due dates of every task of a project as a baseline to compare against later. Returns its id.',
    params: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: 'Project id' },
        name: { type: 'string', description: 'Name of the baseline' },
      },
      required: ['projectId'],
    },
    run: (p: { projectId: string; name?: string }) =>
      workspace().mutate((ws) => {
        const project = ws.projects[p.projectId];
        if (!project) {
          throw new AppError('projects.notFound', 'Project not found', { id: p.projectId });
        }
        const at = new Date().toISOString();
        const dates = Object.fromEntries(
          queries.projectTasksDeep(ws, project.id).map((t) => [t.id, { startOn: t.startOn, dueOn: t.dueOn }]),
        );
        const id = newId();
        project.baselines.push({ id, name: p.name?.trim() || at.slice(0, 10), at, dates });
        return id;
      }),
  });
}
