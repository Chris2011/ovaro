import { API_VERSION, AppError, newId, type Id, type Plugin, type StatusColor, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import StatusSection from './StatusSection.vue';
import StatusWidget from './StatusWidget.vue';
import { STATUS_COLORS } from './summary';

type Target = 'project' | 'portfolio' | 'goal';
const RECORDS = { project: 'projects', portfolio: 'portfolios', goal: 'goals' } as const;

/**
 * Status updates (MASTERPLAN 7.12): colour, title and a Markdown report with template sections on projects, portfolios
 * and goals. A "Status" section in the project Overview (set status, history) and a Home widget with the latest ones.
 */
export const statusUpdatesPlugin: Plugin = {
  manifest: {
    id: 'status-updates',
    name: 'status-updates.name',
    description: 'status-updates.description',
    version: '1.0.1',
    icon: 'megaphone',
    apiVersion: API_VERSION,
    builtin: true,
    dependsOn: ['home', 'view-overview'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const workspace = ctx.services.get('workspace');

    ctx.commands.register({
      id: 'status.post',
      title: 'status-updates.commands.post',
      palette: false,
      undoable: true,
      description:
        'Posts a status update (colour, title, Markdown text) on a project, portfolio or goal and notifies its members; returns its id.',
      params: {
        type: 'object',
        properties: {
          targetType: { type: 'string', enum: ['project', 'portfolio', 'goal'] },
          targetId: { type: 'string' },
          status: { type: 'string', enum: Object.keys(STATUS_COLORS) },
          title: { type: 'string' },
          text: { type: 'string', description: 'Markdown: Summary, What we did, What is next, Blockers' },
        },
        required: ['targetType', 'targetId', 'status', 'title'],
      },
      run: (p: { targetType: Target; targetId: Id; status: StatusColor; title: string; text?: string }) => {
        if (!(p.status in STATUS_COLORS)) {
          throw new AppError('status.invalid', `Unknown status "${p.status}"`, { status: p.status });
        }
        const title = p.title?.trim();
        if (!title) {
          throw new AppError('status.noTitle', 'A status update needs a title');
        }
        const { id, people } = workspace.mutate((w: Workspace) => {
          const target = w[RECORDS[p.targetType]]?.[p.targetId];
          if (!target) {
            throw new AppError(`${RECORDS[p.targetType]}.notFound`, `${p.targetType} "${p.targetId}" not found`, { id: p.targetId });
          }
          const statusId = newId();
          w.statusUpdates[statusId] = {
            id: statusId,
            target: { type: p.targetType, id: p.targetId },
            status: p.status,
            title,
            text: p.text ?? '',
            authorId: w.meId,
            createdAt: new Date().toISOString(),
          };
          if (p.targetType === 'project') {
            w.projects[p.targetId]!.statusId = statusId;
          } else if (p.targetType === 'goal') {
            w.goals[p.targetId]!.status = p.status;
          }
          return { id: statusId, people: [target.ownerId, ...target.memberIds] };
        });
        // Runs inside this command; without the inbox plugin it fails quietly.
        void ctx.commands.execute('inbox.notify', {
          userIds: people,
          kind: 'status',
          targetType: p.targetType,
          targetId: p.targetId,
          text: title,
        });
        return id;
      },
    });

    ctx.services.get('overview').registerSection({ id: 'status', component: StatusSection, props: { ctx }, order: 10 });
    ctx.services.get('home').registerWidget({
      id: 'status-updates',
      title: 'status-updates.latest',
      component: StatusWidget,
      props: { ctx },
      order: 40,
      size: 'half',
    });
  },
};
