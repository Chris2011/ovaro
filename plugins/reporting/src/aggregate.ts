import { dates, queries, type Chart, type Color, type Id, type Ref, type StatusColor, type Task, type Workspace } from '@/plugin-api';

/**
 * Pure chart data for reporting: what a chart counts (its source and filter), how it groups and what it measures.
 * Labels flagged `i18n` are translation keys, the others plain names.
 */
export interface Bucket {
  key: string;
  label: string;
  i18n?: boolean;
  value: number;
  /** Ids behind the bucket for drill-down: tasks, projects, goals or time entries (by source). */
  ids: Id[];
  color?: Color;
}

/** One point of a burn-up / burn-down: scope and completed work at the end of `date`. */
export interface BurnPoint {
  date: string;
  total: number;
  done: number;
}

type Group = [key: string, label: string, i18n?: boolean, color?: Color] | undefined;
interface Row {
  id: Id;
  group: Group;
  value: number;
}

export const STATUS_COLOR: Record<StatusColor, Color> = {
  on_track: 'green',
  at_risk: 'yellow-orange',
  off_track: 'red',
  on_hold: 'blue',
  complete: 'blue-green',
  achieved: 'green',
  partial: 'yellow',
  missed: 'red',
  dropped: 'cool-gray',
};

/** Projects a dashboard target covers: the project itself or every project of a portfolio (nested); none = all. */
export function scopeOf(ws: Workspace, target: Ref | undefined): Id[] | undefined {
  if (target?.type === 'project') {
    return [target.id];
  }
  if (target?.type !== 'portfolio') {
    return undefined;
  }
  const out = new Set<Id>();
  const walk = (id: Id, seen: Set<Id>) => {
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    for (const item of ws.portfolios[id]?.items ?? []) {
      const [kind, ref] = item.split(':') as [string, Id];
      if (kind === 'project' && ws.projects[ref]) {
        out.add(ref);
      } else if (kind === 'portfolio') {
        walk(ref, seen);
      }
    }
  };
  walk(target.id, new Set());
  return [...out];
}

const projectIdsOf = (chart: Chart, scope?: Id[]): Id[] | undefined => (chart.filter?.projectIds?.length ? chart.filter.projectIds : scope);

/** Tasks a chart looks at (subtasks included), before grouping; `withCompletion: false` ignores the completion filter. */
export function chartTasks(ws: Workspace, chart: Chart, scope?: Id[], now = dates.today(), withCompletion = true): Task[] {
  const ids = projectIdsOf(chart, scope);
  const tasks = ids
    ? [...new Map(ids.flatMap((id) => queries.projectTasksDeep(ws, id)).map((t): [Id, Task] => [t.id, t])).values()]
    : Object.values(ws.tasks);
  const filter = withCompletion ? chart.filter : { ...chart.filter, completion: 'all' as const };
  return tasks.filter((t) => queries.matchesFilter(ws, t, filter, now));
}

const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
const user = (ws: Workspace, id: Id | undefined): Group => {
  const u = id ? ws.users[id] : undefined;
  return u ? [u.id, u.name, false, u.color] : ['none', 'views.noAssignee', true];
};
const weekOf = (iso: string | undefined): Group =>
  iso ? [dates.startOfWeek(iso.slice(0, 10)), dates.startOfWeek(iso.slice(0, 10))] : undefined;

function taskProject(ws: Workspace, task: Task, ids?: Id[]) {
  // Subtasks have no memberships of their own: they count where their top-level task lives.
  let top = task;
  for (let n = 0; top.parentId && ws.tasks[top.parentId] && n < 20; n++) {
    top = ws.tasks[top.parentId]!;
  }
  return top.memberships.find((m) => !ids || ids.includes(m.projectId)) ?? top.memberships[0];
}

function taskGroup(ws: Workspace, task: Task, groupBy: string, ids: Id[] | undefined, now: string): Group {
  switch (groupBy) {
    case 'section': {
      const section = ws.sections[taskProject(ws, task, ids)?.sectionId ?? ''];
      return section ? [section.id, section.name] : ['none', 'views.noValue', true];
    }
    case 'assignee':
      return user(ws, task.assigneeId);
    case 'project': {
      const project = ws.projects[taskProject(ws, task, ids)?.projectId ?? ''];
      return project ? [project.id, project.name, false, project.color] : ['none', 'views.noValue', true];
    }
    case 'completed':
      return task.completed ? ['done', 'views.completed', true, 'green'] : ['open', 'views.incomplete', true, 'blue'];
    case 'due': {
      const bucket = queries.dueBucket(task.dueOn, now);
      return [bucket, `views.due.${bucket}`, true];
    }
    case 'week':
      return task.completed ? weekOf(task.completedAt) : undefined;
    case 'none':
      return ['all', 'reporting.total', true];
    default: {
      const field = ws.customFields[groupBy.slice(6)];
      const value = field ? task.values[field.id] : undefined;
      const first = Array.isArray(value) ? value[0] : value;
      const option = field?.options.find((o) => o.id === first);
      if (option) {
        return [option.id, option.name, false, option.color];
      }
      const text = field ? queries.fieldText(ws, field, value) : '';
      return text ? [text, text] : ['none', 'views.noValue', true];
    }
  }
}

function rows(ws: Workspace, chart: Chart, scope: Id[] | undefined, now: string): Row[] {
  const ids = projectIdsOf(chart, scope);
  const { groupBy, measure } = chart;
  switch (chart.source) {
    case 'projects':
      return Object.values(ws.projects)
        .filter((p) => p.kind === 'project' && !p.archived && (!ids || ids.includes(p.id)))
        .map((p) => {
          const status = p.statusId ? ws.statusUpdates[p.statusId]?.status : undefined;
          const team = p.teamId ? ws.teams[p.teamId] : undefined;
          const group: Group =
            groupBy === 'status'
              ? status
                ? [status, `status.${status}`, true, STATUS_COLOR[status]]
                : ['none', 'reporting.noStatus', true]
              : groupBy === 'owner' || groupBy === 'assignee'
                ? user(ws, p.ownerId)
                : groupBy === 'team'
                  ? team
                    ? [team.id, team.name, false, team.color]
                    : ['none', 'views.noValue', true]
                  : ['all', 'reporting.total', true];
          return { id: p.id, group, value: measure === 'progress' ? queries.progress(queries.projectTasks(ws, p.id)).percent : 1 };
        });
    case 'goals':
      return Object.values(ws.goals).map((g) => {
        const team = g.teamId ? ws.teams[g.teamId] : undefined;
        const group: Group =
          groupBy === 'status'
            ? g.status
              ? [g.status, `status.${g.status}`, true, STATUS_COLOR[g.status]]
              : ['none', 'reporting.noStatus', true]
            : groupBy === 'owner' || groupBy === 'assignee'
              ? user(ws, g.ownerId)
              : groupBy === 'team'
                ? team
                  ? [team.id, team.name, false, team.color]
                  : ['none', 'reporting.companyGoals', true]
                : groupBy === 'period'
                  ? [g.timePeriod, g.timePeriod]
                  : ['all', 'reporting.total', true];
        return { id: g.id, group, value: 1 };
      });
    case 'time': {
      const inScope = ids ? new Set(chartTasks(ws, { ...chart, filter: { projectIds: ids } }, undefined, now).map((t) => t.id)) : undefined;
      return Object.values(ws.timeEntries)
        .filter((e) => !inScope || inScope.has(e.taskId))
        .map((e) => {
          const task = ws.tasks[e.taskId];
          const group: Group =
            groupBy === 'assignee' || groupBy === 'owner'
              ? user(ws, e.userId)
              : groupBy === 'week'
                ? weekOf(e.date)
                : groupBy === 'task'
                  ? [e.taskId, task?.name ?? '?']
                  : groupBy === 'project' && task
                    ? taskGroup(ws, task, 'project', ids, now)
                    : ['all', 'reporting.total', true];
          return { id: e.id, group, value: measure === 'count' ? 1 : e.minutes };
        });
    }
    default:
      return chartTasks(ws, chart, scope, now).map((t) => {
        const [kind, fieldId = ''] = measure.split(':');
        const value = kind === 'count' ? 1 : kind === 'minutes' ? (t.estimateMinutes ?? 0) : num(t.values[fieldId]);
        return { id: t.id, group: taskGroup(ws, t, groupBy, ids, now), value };
      });
  }
}

const ORDERED = ['section', 'week', 'due', 'completed', 'period'];
const DUE_ORDER = ['overdue', 'today', 'tomorrow', 'this-week', 'next-week', 'later', 'none'];

/** Groups and measures a chart's items: one bucket per group, ordered by section / time where that matters, else by value. */
export function aggregate(ws: Workspace, chart: Chart, scope?: Id[], now = dates.today()): Bucket[] {
  const buckets = new Map<string, Bucket & { n: number }>();
  for (const row of rows(ws, chart, scope, now)) {
    if (!row.group) {
      continue;
    }
    const [key, label, i18n, color] = row.group;
    const b = buckets.get(key) ?? { key, label, i18n, color, value: 0, ids: [], n: 0 };
    b.value += row.value;
    b.n++;
    b.ids.push(row.id);
    buckets.set(key, b);
  }
  const avg = chart.measure.startsWith('avg:') || chart.measure === 'progress';
  const out = [...buckets.values()].map(({ n, ...b }) => ({ ...b, value: avg && n ? Math.round((b.value / n) * 100) / 100 : b.value }));
  if (chart.groupBy === 'due') {
    return out.sort((a, b) => DUE_ORDER.indexOf(a.key) - DUE_ORDER.indexOf(b.key));
  }
  if (chart.groupBy === 'week' || chart.groupBy === 'period') {
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }
  return ORDERED.includes(chart.groupBy) ? out : out.sort((a, b) => b.value - a.value);
}

/** Scope and completed tasks at the end of each of the last `weeks` weeks up to `now` (burn-up / burn-down). */
export function burnSeries(ws: Workspace, chart: Chart, scope?: Id[], now = dates.today(), weeks = 8): BurnPoint[] {
  const tasks = chartTasks(ws, chart, scope, now, false);
  return Array.from({ length: weeks + 1 }, (_, i) => {
    const date = dates.addDays(now, (i - weeks) * 7);
    return {
      date,
      total: tasks.filter((t) => t.createdAt.slice(0, 10) <= date).length,
      done: tasks.filter((t) => t.completed && (t.completedAt ?? '').slice(0, 10) <= date).length,
    };
  });
}

/** The single number of a `number` chart: the sum (or average) over everything it counts. */
export const total = (ws: Workspace, chart: Chart, scope?: Id[], now = dates.today()): number =>
  aggregate(ws, { ...chart, groupBy: 'none' }, scope, now)[0]?.value ?? 0;

/** Charts a new project dashboard starts with; `title` translates the default titles. */
export function defaultCharts(title: (key: string) => string): Omit<Chart, 'id'>[] {
  return [
    {
      title: title('reporting.defaults.bySection'),
      kind: 'column',
      source: 'tasks',
      groupBy: 'section',
      measure: 'count',
      filter: { completion: 'incomplete' },
      size: 'half',
    },
    {
      title: title('reporting.defaults.byAssignee'),
      kind: 'bar',
      source: 'tasks',
      groupBy: 'assignee',
      measure: 'count',
      filter: { completion: 'incomplete' },
      size: 'half',
    },
    {
      title: title('reporting.defaults.upcoming'),
      kind: 'donut',
      source: 'tasks',
      groupBy: 'assignee',
      measure: 'count',
      filter: { completion: 'incomplete', due: 'this-week' },
      size: 'half',
    },
    { title: title('reporting.defaults.burnup'), kind: 'burnup', source: 'tasks', groupBy: 'week', measure: 'count', size: 'half' },
  ];
}
