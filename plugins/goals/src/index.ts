import { AppError, newId, type Goal, type GoalMetric, type Id, type Plugin, type StatusColor, type Workspace } from '@/plugin-api';
import GoalPage from './GoalPage.vue';
import GoalsPage from './GoalsPage.vue';
import GoalsWidget from './GoalsWidget.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { activatePortfolios } from './portfolios';
import { wouldCycle } from './progress';
import pkg from '../package.json';

const STATUSES: StatusColor[] = ['on_track', 'at_risk', 'off_track', 'on_hold', 'achieved', 'partial', 'missed', 'dropped'];
const METRIC = {
  type: 'object',
  description: 'Metric: kind (percent, number, currency, none), initial, current, target, unit and progress source.',
  properties: {
    kind: { type: 'string', enum: ['percent', 'number', 'currency', 'none'] },
    initial: { type: 'number' },
    current: { type: 'number' },
    target: { type: 'number' },
    unit: { type: 'string' },
    source: { type: 'string', enum: ['manual', 'subgoals', 'projects', 'tasks'] },
  },
} as const;

interface GoalParams {
  id: Id;
  name?: string;
  description?: string;
  ownerId?: Id;
  teamId?: Id;
  timePeriod?: string;
  parentId?: Id;
  metric?: Partial<GoalMetric>;
  weights?: Record<Id, number>;
  memberIds?: Id[];
}

/**
 * Goals and portfolios (MASTERPLAN 7.15). Goals: company, team and personal goals in a hierarchy, a strategy map,
 * metrics whose progress comes from the goal itself, its sub-goals (weighted), its projects or their tasks, status
 * updates and comments. Portfolios: see `portfolios/`.
 */
export const goalsPlugin: Plugin = {
  manifest: {
    id: 'goals',
    name: 'goals.pluginName',
    description: 'goals.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'strategy',
    dependsOn: ['home'],
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
    const need = (ws: Workspace, id: Id): Goal => {
      const goal = ws.goals[id];
      if (!goal) {
        throw new AppError('goals.notFound', `Goal "${id}" not found`, { id });
      }
      return goal;
    };
    const name = (text: string | undefined) => {
      if (!text?.trim()) {
        throw new AppError('goals.emptyName', 'A goal needs a name');
      }
      return text.trim();
    };
    const setParent = (ws: Workspace, goal: Goal, parentId: Id | undefined) => {
      if (parentId && (!ws.goals[parentId] || wouldCycle(ws, goal.id, parentId))) {
        throw new AppError('goals.badParent', 'That parent would create a loop', { parentId });
      }
      goal.parentId = parentId || undefined;
    };

    ctx.commands.register({
      id: 'goal.create',
      title: 'goals.commands.create',
      palette: false,
      undoable: true,
      description: 'Creates a goal (company goal without teamId) and returns its id.',
      params: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          ownerId: { type: 'string', description: 'User id, default me' },
          teamId: { type: 'string', description: 'Team id; empty for a company goal' },
          timePeriod: { type: 'string', description: 'e.g. "2026", "Q4 2026"' },
          parentId: { type: 'string', description: 'Parent goal id' },
          metric: METRIC,
        },
        required: ['name'],
      },
      run: (p: Omit<GoalParams, 'id'>) =>
        mutate((ws) => {
          const id = newId();
          const goal: Goal = {
            id,
            name: name(p.name),
            description: p.description ?? '',
            ownerId: p.ownerId && ws.users[p.ownerId] ? p.ownerId : ws.meId,
            teamId: p.teamId && ws.teams[p.teamId] ? p.teamId : undefined,
            timePeriod: p.timePeriod ?? String(new Date().getFullYear()),
            supportingProjectIds: [],
            supportingPortfolioIds: [],
            metric: { kind: 'percent', initial: 0, target: 100, current: 0, source: 'manual', ...p.metric },
            memberIds: [ws.meId],
            createdAt: new Date().toISOString(),
          };
          ws.goals[id] = goal;
          setParent(ws, goal, p.parentId);
          return id;
        }),
    });
    ctx.commands.register({
      id: 'goal.update',
      title: 'goals.commands.update',
      palette: false,
      undoable: true,
      description:
        'Changes a goal: name, description, owner, team (empty: company goal), time period, parent (empty: none), metric fields, sub-goal weights, members.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          description: { type: 'string' },
          ownerId: { type: 'string' },
          teamId: { type: 'string' },
          timePeriod: { type: 'string' },
          parentId: { type: 'string' },
          metric: METRIC,
          weights: { type: 'object', description: 'Sub-goal id → weight' },
          memberIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['id'],
      },
      run: (p: GoalParams) =>
        mutate((ws) => {
          const goal = need(ws, p.id);
          if (p.name !== undefined) {
            goal.name = name(p.name);
          }
          if (p.description !== undefined) {
            goal.description = p.description;
          }
          if (p.ownerId && ws.users[p.ownerId]) {
            goal.ownerId = p.ownerId;
          }
          if (p.teamId !== undefined) {
            goal.teamId = p.teamId && ws.teams[p.teamId] ? p.teamId : undefined;
          }
          if (p.timePeriod !== undefined) {
            goal.timePeriod = p.timePeriod;
          }
          if (p.parentId !== undefined) {
            setParent(ws, goal, p.parentId);
          }
          if (p.metric) {
            goal.metric = { ...goal.metric, ...p.metric };
          }
          if (p.weights) {
            goal.weights = { ...goal.weights, ...p.weights };
          }
          if (p.memberIds) {
            goal.memberIds = p.memberIds.filter((id) => ws.users[id]);
          }
        }),
    });
    ctx.commands.register({
      id: 'goal.delete',
      title: 'goals.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a goal; its sub-goals move up to its parent.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        mutate((ws) => {
          const goal = need(ws, p.id);
          for (const g of Object.values(ws.goals)) {
            if (g.parentId === goal.id) {
              g.parentId = goal.parentId;
            }
          }
          for (const s of Object.values(ws.statusUpdates)) {
            if (s.target.type === 'goal' && s.target.id === goal.id) {
              delete ws.statusUpdates[s.id];
            }
          }
          ws.favorites = ws.favorites.filter((r) => r !== `goal:${goal.id}`);
          ws.recent = ws.recent.filter((r) => r !== `goal:${goal.id}`);
          delete ws.goals[goal.id];
        }),
    });
    ctx.commands.register({
      id: 'goal.setProgress',
      title: 'goals.commands.setProgress',
      palette: false,
      undoable: true,
      description: 'Sets the current value of a goal metric (manual progress).',
      params: { type: 'object', properties: { id: { type: 'string' }, current: { type: 'number' } }, required: ['id', 'current'] },
      run: (p: { id: Id; current: number }) =>
        mutate((ws) => {
          need(ws, p.id).metric.current = Number(p.current) || 0;
        }),
    });
    ctx.commands.register({
      id: 'goal.setStatus',
      title: 'goals.commands.setStatus',
      palette: false,
      undoable: true,
      description: 'Sets the status of a goal and posts a status update (title and Markdown text) to it.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          status: { type: 'string', enum: STATUSES },
          title: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['id', 'status'],
      },
      run: (p: { id: Id; status: StatusColor; title?: string; text?: string }) =>
        mutate((ws) => {
          const goal = need(ws, p.id);
          if (!STATUSES.includes(p.status)) {
            throw new AppError('goals.badStatus', `Unknown status "${p.status}"`, { status: p.status });
          }
          goal.status = p.status;
          const id = newId();
          ws.statusUpdates[id] = {
            id,
            target: { type: 'goal', id: goal.id },
            status: p.status,
            title: p.title?.trim() || goal.name,
            text: p.text ?? '',
            authorId: ws.meId,
            createdAt: new Date().toISOString(),
          };
          return id;
        }),
    });
    ctx.commands.register({
      id: 'goal.link',
      title: 'goals.commands.link',
      palette: false,
      undoable: true,
      description: 'Adds (or with remove: true removes) a supporting project or portfolio of a goal.',
      params: {
        type: 'object',
        properties: {
          goalId: { type: 'string' },
          projectId: { type: 'string' },
          portfolioId: { type: 'string' },
          remove: { type: 'boolean' },
        },
        required: ['goalId'],
      },
      run: (p: { goalId: Id; projectId?: Id; portfolioId?: Id; remove?: boolean }) =>
        mutate((ws) => {
          const goal = need(ws, p.goalId);
          const [list, id, exists] = p.projectId
            ? [goal.supportingProjectIds, p.projectId, !!ws.projects[p.projectId]]
            : [goal.supportingPortfolioIds, p.portfolioId ?? '', !!ws.portfolios[p.portfolioId ?? '']];
          const at = list.indexOf(id);
          if (p.remove) {
            if (at >= 0) {
              list.splice(at, 1);
            }
          } else if (!exists) {
            throw new AppError('goals.badLink', 'Project or portfolio not found', { id });
          } else if (at < 0) {
            list.push(id);
          }
        }),
    });
    ctx.commands.register({
      id: 'goals.new',
      title: 'goals.commands.new',
      remote: false,
      run: async () => {
        const r = await ctx.commands.execute<Id>('goal.create', { name: ctx.i18n.t('goals.untitled') });
        if (r.ok) {
          await ctx.ui.navigate(`/goals/${r.value}`);
        }
      },
    });

    ctx.ui.registerRoute({ path: '/goals', component: GoalsPage, props: { ctx }, meta: { hub: 'strategy' } });
    ctx.ui.registerRoute({ path: '/goals/:id', component: GoalPage, props: { ctx }, meta: { hub: 'strategy' } });
    ctx.ui.registerNavItem({ id: 'goals', hub: 'strategy', label: 'goals.name', icon: 'target', to: '/goals', order: 10 });
    activatePortfolios(ctx);
    ctx.ui.registerCreateItem({ id: 'goal', label: 'goals.goal', icon: 'target', command: 'goals.new', order: 40 });
    ctx.services
      .get('home')
      .registerWidget({ id: 'goals', title: 'goals.myGoals', component: GoalsWidget, props: { ctx }, order: 30, size: 'half' });
  },
};

export default goalsPlugin;
