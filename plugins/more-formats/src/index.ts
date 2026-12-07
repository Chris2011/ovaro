import { queries, type Plugin, type Workspace } from '@/plugin-api';
import { buildIcs } from './ical';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { isTrelloBoard, trelloToFragment } from './trello';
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
 * More formats for import and export:
 * - Calendar export (iCalendar, `.ics`): every task with a due date as an all-day event – for a project (its "…" menu)
 *   or for My tasks (`format-ical.myTasks`). Import the file into Google Calendar, Outlook or Apple Calendar.
 * - Trello import: a board's JSON export becomes a new project – lists as sections, cards as tasks, labels as tags,
 *   checklists as subtasks, members as people. Run "Import Trello board" from the command palette.
 */
export const moreFormatsPlugin: Plugin = {
  manifest: {
    id: 'more-formats',
    name: 'more-formats.name',
    description: 'more-formats.description',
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
    const formats = ctx.services.get('formats');
    formats.register({
      id: 'trello',
      name: 'format-trello.format',
      extensions: ['json'],
      scopes: [],
      read: async (file, ws) => {
        const data: unknown = JSON.parse(formats.text(file));
        if (!isTrelloBoard(data)) {
          throw new Error('Not a Trello board export (lists and cards are missing)');
        }
        const { fragment, projectId } = trelloToFragment(data, ws);
        return { kind: 'fragment', fragment, projectId };
      },
    });
    ctx.commands.register({
      id: 'format-trello.import',
      title: 'format-trello.import',
      category: 'app',
      remote: false,
      description: 'Picks a Trello board JSON export and imports it as a new project.',
      run: async () => {
        const r = await ctx.commands.execute('data.import', { formatId: 'trello' });
        if (!r.ok) {
          throw r.error;
        }
        return r.value;
      },
    });
  },
};

export default moreFormatsPlugin;
