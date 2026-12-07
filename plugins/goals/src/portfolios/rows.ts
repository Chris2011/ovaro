import {
  queries,
  type Color,
  type FieldValue,
  type Id,
  type Portfolio,
  type Ref,
  type StatusUpdate,
  type Task,
  type Workspace,
} from '@/plugin-api';

/** Field values of portfolio rows: portfolio id → item (`project:<id>` …) → field id → value. */
export type FieldValues = Record<Id, Record<string, Record<Id, FieldValue>>>;

/** One row of a portfolio: a project or a nested portfolio, with what the list, timeline and charts show. */
export interface ItemRow {
  item: string;
  kind: 'project' | 'portfolio';
  id: Id;
  name: string;
  color: Color;
  to: string;
  ownerId: Id;
  status?: StatusUpdate;
  percent: number;
  open: number;
  done: number;
  startOn?: string;
  dueOn?: string;
  projectIds: Id[];
}

/** The newest status update of a project or portfolio. */
export const latestStatus = (ws: Workspace, target: Ref): StatusUpdate | undefined =>
  Object.values(ws.statusUpdates)
    .filter((s) => s.target.type === target.type && s.target.id === target.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

/** Project ids inside a portfolio, nested portfolios included, each once. */
export function projectsIn(ws: Workspace, portfolioId: Id, seen = new Set<Id>()): Id[] {
  if (seen.has(portfolioId)) {
    return [];
  }
  seen.add(portfolioId);
  const ids = (ws.portfolios[portfolioId]?.items ?? []).flatMap((item) => {
    const [kind, id = ''] = item.split(':');
    return kind === 'project' ? (ws.projects[id] ? [id] : []) : projectsIn(ws, id, seen);
  });
  return [...new Set(ids)];
}

export function itemRow(ws: Workspace, item: string): ItemRow | undefined {
  const [kind, id = ''] = item.split(':') as ['project' | 'portfolio', Id];
  const entity = kind === 'project' ? ws.projects[id] : ws.portfolios[id];
  if (!entity) {
    return undefined;
  }
  const projectIds = kind === 'project' ? [id] : projectsIn(ws, id);
  const tasks: Task[] = projectIds.flatMap((p) => queries.projectTasks(ws, p));
  const { done, total, percent } = queries.progress(tasks);
  const projects = projectIds.map((p) => ws.projects[p]!);
  const starts = projects
    .map((p) => p.startOn)
    .filter((d): d is string => !!d)
    .sort();
  const dues = projects
    .map((p) => p.dueOn)
    .filter((d): d is string => !!d)
    .sort();
  return {
    item,
    kind,
    id,
    name: entity.name,
    color: entity.color,
    to: kind === 'project' ? `/projects/${id}` : `/portfolios/${id}`,
    ownerId: entity.ownerId,
    status: latestStatus(ws, { type: kind, id }),
    percent,
    open: total - done,
    done,
    startOn: starts[0],
    dueOn: dues[dues.length - 1],
    projectIds,
  };
}

export const rowsOf = (ws: Workspace, portfolio: Portfolio): ItemRow[] =>
  portfolio.items.map((i) => itemRow(ws, i)).filter((r): r is ItemRow => !!r);
