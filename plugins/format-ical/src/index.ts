import { queries, type Plugin, type Workspace } from '@/plugin-api';
import { buildIcs } from './ical';
import de from './i18n/de.json';
import en from './i18n/en.json';
import pkg from '../package.json';

function download(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Calendar export (iCalendar, `.ics`): every task with a due date as an all-day event – for a project (its "…" menu)
 * or for My tasks (`format-ical.myTasks`). Import the file into Google Calendar, Outlook or Apple Calendar.
 */
export const formatIcalPlugin: Plugin = {
  manifest: {
    id: 'format-ical',
    name: 'format-ical.name',
    description: 'format-ical.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    ctx.services.get('formats').register({
      id: 'ical',
      name: 'format-ical.format',
      extensions: ['ics'],
      mimeTypes: ['text/calendar'],
      scopes: ['project'],
      write: async (ws, scope) => {
        const project = scope.projectId ? ws.projects[scope.projectId] : undefined;
        const tasks = project ? queries.projectTasksDeep(ws, project.id) : [];
        return { data: new Blob([buildIcs(project?.name ?? ws.name, tasks)], { type: 'text/calendar' }), extension: 'ics' };
      },
    });
    ctx.commands.register({
      id: 'format-ical.exportProject',
      title: 'format-ical.exportProject',
      palette: false,
      remote: false,
      description: 'Downloads the tasks with a due date of a project as an iCalendar (.ics) file.',
      params: { type: 'object', properties: { projectId: { type: 'string' } }, required: ['projectId'] },
      run: async (p: { projectId: string }) => {
        const r = await ctx.commands.execute('data.export', { formatId: 'ical', projectId: p.projectId });
        if (!r.ok) {
          throw r.error;
        }
      },
    });
    ctx.commands.register({
      id: 'format-ical.myTasks',
      title: 'format-ical.myTasks',
      category: 'app',
      remote: false,
      description: 'Downloads my tasks with a due date as an iCalendar (.ics) file.',
      run: () => {
        const ws = ctx.workspace.get() as Workspace;
        const tasks = Object.values(ws.tasks).filter((x) => x.assigneeId === ws.meId);
        download(buildIcs(ctx.i18n.t('format-ical.myTasksCalendar'), tasks), 'my-tasks.ics');
      },
    });
    ctx.ui.registerProjectMenuItem({
      id: 'export',
      label: 'format-ical.exportProject',
      icon: 'calendar',
      command: 'format-ical.exportProject',
    });
  },
};

export default formatIcalPlugin;
