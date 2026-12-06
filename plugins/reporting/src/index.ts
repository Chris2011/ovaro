import type { Component } from 'vue';
import { AppError, newId, type Chart, type Dashboard, type Id, type Plugin, type Ref, type Workspace } from '@/plugin-api';
import { defaultCharts } from './aggregate';
import DashboardPage from './DashboardPage.vue';
import DashboardView from './DashboardView.vue';
import de from './i18n/de.json';
import en from './i18n/en.json';
import ProjectDashboard from './ProjectDashboard.vue';
import ReportingPage from './ReportingPage.vue';
import pkg from '../package.json';

/** Lets other plugins show a dashboard: `<component :is="dashboardView" :ctx :target="{ type: 'portfolio', id }" />`. */
export interface ReportingService {
  dashboardView: Component;
}

declare module '@/plugin-api' {
  interface ServiceMap {
    reporting: ReportingService;
  }
}

const KINDS = ['bar', 'column', 'line', 'donut', 'number', 'burnup', 'burndown', 'lollipop'] as const;
const CHART = {
  type: 'object',
  description: 'A chart: title, kind, source, groupBy, measure, optional filter (TaskFilter plus projectIds) and size.',
  properties: {
    title: { type: 'string' },
    kind: { type: 'string', enum: KINDS },
    source: { type: 'string', enum: ['tasks', 'projects', 'goals', 'time'] },
    groupBy: {
      type: 'string',
      description: 'section, assignee, project, completed, due, week, field:<enum field id>, status, owner, team, period, task, none',
    },
    measure: { type: 'string', description: 'count, sum:<number field id>, avg:<number field id>, minutes, progress (projects)' },
    filter: { type: 'object', description: 'e.g. {"completion":"incomplete","projectIds":["…"]}' },
    size: { type: 'string', enum: ['half', 'full'] },
  },
} as const;

/**
 * Reporting (MASTERPLAN 7.15): dashboards of charts over tasks, projects, goals and time – universal ones on the
 * Reporting page, one per project (its Dashboard tab) and per portfolio. Charts are plain SVG with a data table for
 * screen readers; a click on a bar lists its tasks.
 */
export const reportingPlugin: Plugin = {
  manifest: {
    id: 'reporting',
    name: 'reporting.name',
    description: 'reporting.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'strategy',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
    const board = (ws: Workspace, id: Id): Dashboard => {
      const d = ws.dashboards[id];
      if (!d) {
        throw new AppError('reporting.notFound', `Dashboard "${id}" not found`, { id });
      }
      return d;
    };
    const chartOf = (d: Dashboard, id: Id): Chart => {
      const c = d.charts.find((x) => x.id === id);
      if (!c) {
        throw new AppError('reporting.chartNotFound', `Chart "${id}" not found`, { id });
      }
      return c;
    };
    const clean = (c: Partial<Chart>): Partial<Chart> => {
      if (c.kind && !(KINDS as readonly string[]).includes(c.kind)) {
        throw new AppError('reporting.badKind', `Unknown chart kind "${c.kind}"`, { kind: c.kind });
      }
      const { title, kind, source, groupBy, measure, filter, size } = c;
      return Object.fromEntries(Object.entries({ title, kind, source, groupBy, measure, filter, size }).filter(([, v]) => v !== undefined));
    };

    ctx.commands.register({
      id: 'dashboard.create',
      title: 'reporting.commands.create',
      palette: false,
      undoable: true,
      description:
        'Creates a dashboard and returns its id: universal without target, or for a project or portfolio; defaults: true adds the standard charts.',
      params: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          targetType: { type: 'string', enum: ['project', 'portfolio'] },
          targetId: { type: 'string' },
          defaults: { type: 'boolean' },
        },
      },
      run: (p: { name?: string; targetType?: 'project' | 'portfolio'; targetId?: Id; defaults?: boolean }) =>
        mutate((ws) => {
          const target: Ref | undefined = p.targetType && p.targetId ? { type: p.targetType, id: p.targetId } : undefined;
          if (target && !(target.type === 'project' ? ws.projects : ws.portfolios)[target.id]) {
            throw new AppError('reporting.badTarget', 'Project or portfolio not found', { id: target.id });
          }
          const id = newId();
          ws.dashboards[id] = {
            id,
            name: p.name?.trim() || ctx.i18n.t('reporting.untitled'),
            target,
            charts: p.defaults ? defaultCharts(ctx.i18n.t).map((c) => ({ ...c, id: newId() })) : [],
            createdAt: new Date().toISOString(),
          };
          return id;
        }),
    });
    ctx.commands.register({
      id: 'dashboard.ensure',
      title: 'reporting.commands.ensure',
      palette: false,
      // the app makes it the first time a Dashboard tab opens: no undo step for it
      undoable: 'silent',
      description: 'Returns the dashboard of a project or portfolio; creates one with the default charts when there is none.',
      params: {
        type: 'object',
        properties: {
          targetType: { type: 'string', enum: ['project', 'portfolio'] },
          targetId: { type: 'string' },
          name: { type: 'string' },
        },
        required: ['targetType', 'targetId'],
      },
      run: async (p: { targetType: 'project' | 'portfolio'; targetId: Id; name?: string }) => {
        const ws = ctx.workspace.get() as Workspace;
        const found = Object.values(ws.dashboards).find((d) => d.target?.type === p.targetType && d.target.id === p.targetId);
        if (found) {
          return found.id;
        }
        const r = await ctx.commands.execute<Id>('dashboard.create', { ...p, defaults: true });
        if (!r.ok) {
          throw r.error;
        }
        return r.value;
      },
    });
    ctx.commands.register({
      id: 'dashboard.update',
      title: 'reporting.commands.update',
      palette: false,
      undoable: true,
      description: 'Renames a dashboard.',
      params: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } }, required: ['id', 'name'] },
      run: (p: { id: Id; name: string }) =>
        mutate((ws) => {
          board(ws, p.id).name = p.name.trim() || ctx.i18n.t('reporting.untitled');
        }),
    });
    ctx.commands.register({
      id: 'dashboard.delete',
      title: 'reporting.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a dashboard with its charts.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        mutate((ws) => {
          board(ws, p.id);
          delete ws.dashboards[p.id];
        }),
    });
    ctx.commands.register({
      id: 'chart.add',
      title: 'reporting.commands.addChart',
      palette: false,
      undoable: true,
      description: 'Adds a chart to a dashboard and returns its id.',
      params: { type: 'object', properties: { dashboardId: { type: 'string' }, chart: CHART }, required: ['dashboardId', 'chart'] },
      run: (p: { dashboardId: Id; chart: Partial<Chart> }) =>
        mutate((ws) => {
          const id = newId();
          board(ws, p.dashboardId).charts.push({
            id,
            title: '',
            kind: 'column',
            source: 'tasks',
            groupBy: 'section',
            measure: 'count',
            size: 'half',
            ...clean(p.chart),
          });
          return id;
        }),
    });
    ctx.commands.register({
      id: 'chart.update',
      title: 'reporting.commands.updateChart',
      palette: false,
      undoable: true,
      description: 'Changes a chart of a dashboard (any chart property).',
      params: {
        type: 'object',
        properties: { dashboardId: { type: 'string' }, chartId: { type: 'string' }, chart: CHART },
        required: ['dashboardId', 'chartId', 'chart'],
      },
      run: (p: { dashboardId: Id; chartId: Id; chart: Partial<Chart> }) =>
        mutate((ws) => {
          Object.assign(chartOf(board(ws, p.dashboardId), p.chartId), clean(p.chart));
        }),
    });
    ctx.commands.register({
      id: 'chart.delete',
      title: 'reporting.commands.deleteChart',
      palette: false,
      undoable: true,
      description: 'Removes a chart from a dashboard.',
      params: {
        type: 'object',
        properties: { dashboardId: { type: 'string' }, chartId: { type: 'string' } },
        required: ['dashboardId', 'chartId'],
      },
      run: (p: { dashboardId: Id; chartId: Id }) =>
        mutate((ws) => {
          const d = board(ws, p.dashboardId);
          d.charts.splice(d.charts.indexOf(chartOf(d, p.chartId)), 1);
        }),
    });
    ctx.commands.register({
      id: 'chart.move',
      title: 'reporting.commands.moveChart',
      palette: false,
      undoable: true,
      description: 'Moves a chart up (delta -1) or down (delta 1) on its dashboard.',
      params: {
        type: 'object',
        properties: { dashboardId: { type: 'string' }, chartId: { type: 'string' }, delta: { type: 'integer' } },
        required: ['dashboardId', 'chartId', 'delta'],
      },
      run: (p: { dashboardId: Id; chartId: Id; delta: number }) =>
        mutate((ws) => {
          const d = board(ws, p.dashboardId);
          const from = d.charts.indexOf(chartOf(d, p.chartId));
          const to = Math.max(0, Math.min(d.charts.length - 1, from + Math.sign(p.delta)));
          d.charts.splice(to, 0, ...d.charts.splice(from, 1));
        }),
    });

    ctx.services.provide('reporting', { dashboardView: DashboardView });
    ctx.ui.registerRoute({ path: '/reporting', component: ReportingPage, props: { ctx }, meta: { hub: 'strategy' } });
    ctx.ui.registerRoute({ path: '/reporting/:id', component: DashboardPage, props: { ctx }, meta: { hub: 'strategy' } });
    ctx.ui.registerNavItem({ id: 'reporting', hub: 'strategy', label: 'reporting.name', icon: 'dashboard', to: '/reporting', order: 20 });
    ctx.ui.registerProjectView({
      kind: 'dashboard',
      label: 'views.dashboard',
      icon: 'dashboard',
      component: ProjectDashboard,
      props: { ctx },
      order: 60,
    });
  },
};

export default reportingPlugin;
