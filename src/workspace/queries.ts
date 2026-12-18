import { addDays, daysBetween, startOfWeek, today } from '@/shared/dates';
import type { CustomField, FieldValue, Id, Project, Section, Task, TaskFilter, ViewConfig, Workspace } from './types';

/**
 * Pure reads over a workspace: what views, rules, the command bar and plugins ask (MASTERPLAN 5.3). No writes here;
 * those are commands.
 */

export const isMine = (ws: Workspace, task: Task): boolean => task.assigneeId === ws.meId;

export function myTasksProject(ws: Workspace, userId: Id = ws.meId): Project | undefined {
  return Object.values(ws.projects).find((p) => p.kind === 'my-tasks' && p.ownerId === userId);
}

export const sectionsOf = (ws: Workspace, project: Project): Section[] =>
  project.sectionIds.map((id) => ws.sections[id]).filter((s): s is Section => !!s);

export const tasksOf = (ws: Workspace, section: Section): Task[] => section.taskIds.map((id) => ws.tasks[id]).filter((t): t is Task => !!t);

/** Top-level tasks of a project in board/list order. */
export function projectTasks(ws: Workspace, projectId: Id): Task[] {
  const project = ws.projects[projectId];
  return project ? sectionsOf(ws, project).flatMap((s) => tasksOf(ws, s)) : [];
}

/** Every task of a project including subtasks (depth first). */
export function projectTasksDeep(ws: Workspace, projectId: Id): Task[] {
  const out: Task[] = [];
  const walk = (t: Task) => {
    out.push(t);
    t.subtaskIds.forEach((id) => ws.tasks[id] && walk(ws.tasks[id]));
  };
  projectTasks(ws, projectId).forEach(walk);
  return out;
}

/**
 * The dates spanned by all subtasks of a task on every level (completed ones too): the earliest start and the latest
 * due date, a task with one date counting it as both. Undefined when no subtask has a date.
 */
export function subtaskSpan(ws: Workspace, task: Task): { startOn: string; dueOn: string } | undefined {
  let startOn: string | undefined;
  let dueOn: string | undefined;
  const walk = (t: Task) => {
    for (const sub of t.subtaskIds.map((id) => ws.tasks[id]).filter((s): s is Task => !!s)) {
      const from = sub.startOn ?? sub.dueOn;
      const to = sub.dueOn ?? sub.startOn;
      if (from && (!startOn || from < startOn)) {
        startOn = from;
      }
      if (to && (!dueOn || to > dueOn)) {
        dueOn = to;
      }
      walk(sub);
    }
  };
  walk(task);
  return startOn && dueOn ? { startOn, dueOn } : undefined;
}

/** True when a subtask has a date outside its parent's start–due range (only the dates the parent has count). */
export function outsideParent(ws: Workspace, task: Task): boolean {
  const parent = task.parentId ? ws.tasks[task.parentId] : undefined;
  const from = task.startOn ?? task.dueOn;
  const to = task.dueOn ?? task.startOn;
  if (!parent || !from || !to) {
    return false;
  }
  return (!!parent.startOn && from < parent.startOn) || (!!parent.dueOn && to > parent.dueOn);
}

/** Projects a task lives in (not My tasks). */
export const taskProjects = (ws: Workspace, task: Task): Project[] =>
  task.memberships.map((m) => ws.projects[m.projectId]).filter((p): p is Project => !!p);

/** The section a task sits in within `projectId` (also My tasks). */
export function sectionOf(ws: Workspace, taskId: Id, projectId: Id): Section | undefined {
  const project = ws.projects[projectId];
  return project && sectionsOf(ws, project).find((s) => s.taskIds.includes(taskId));
}

/** Parent chain, root first. */
export function ancestors(ws: Workspace, task: Task): Task[] {
  const chain: Task[] = [];
  let parent = task.parentId ? ws.tasks[task.parentId] : undefined;
  while (parent && chain.length < 20) {
    chain.unshift(parent);
    parent = parent.parentId ? ws.tasks[parent.parentId] : undefined;
  }
  return chain;
}

export const isOverdue = (task: Task, now = today()): boolean => !task.completed && !!task.dueOn && task.dueOn < now;

/** Tasks that block `task` and are still open. */
export const openBlockers = (ws: Workspace, task: Task): Task[] =>
  task.dependencyIds.map((id) => ws.tasks[id]).filter((t): t is Task => !!t && !t.completed);

/** Tasks waiting for `task`. */
export const dependents = (ws: Workspace, taskId: Id): Task[] => Object.values(ws.tasks).filter((t) => t.dependencyIds.includes(taskId));

export function progress(tasks: Task[]): { done: number; total: number; percent: number } {
  const done = tasks.filter((t) => t.completed).length;
  return { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

export function matchesFilter(_ws: Workspace, task: Task, filter: TaskFilter | undefined, now = today()): boolean {
  if (!filter) {
    return true;
  }
  const completion = filter.completion ?? 'all';
  if (completion === 'incomplete' && task.completed) {
    return false;
  }
  if (completion === 'completed' && !task.completed) {
    return false;
  }
  if (filter.completedSinceDays != null && task.completed && task.completedAt) {
    if (daysBetween(task.completedAt.slice(0, 10), now) > filter.completedSinceDays) {
      return false;
    }
  }
  if (filter.assigneeIds?.length && !filter.assigneeIds.includes(task.assigneeId ?? '')) {
    return false;
  }
  if (filter.due) {
    const due = task.dueOn;
    const week = startOfWeek(now);
    const ok =
      (filter.due === 'no-date' && !due) ||
      (filter.due === 'overdue' && isOverdue(task, now)) ||
      (filter.due === 'today' && due === now) ||
      (filter.due === 'this-week' && !!due && due >= week && due < addDays(week, 7)) ||
      (filter.due === 'next-week' && !!due && due >= addDays(week, 7) && due < addDays(week, 14));
    if (!ok) {
      return false;
    }
  }
  if (filter.tagIds?.length && !filter.tagIds.some((id) => task.tagIds.includes(id))) {
    return false;
  }
  for (const [fieldId, wanted] of Object.entries(filter.fieldValues ?? {})) {
    if (!wanted.length) {
      continue;
    }
    const value = task.values[fieldId];
    const have = Array.isArray(value) ? value : value == null ? [] : [String(value)];
    if (!wanted.some((w) => have.includes(w))) {
      return false;
    }
  }
  if (filter.text?.trim()) {
    const q = filter.text.trim().toLowerCase();
    if (!task.name.toLowerCase().includes(q) && !task.notes.toLowerCase().includes(q)) {
      return false;
    }
  }
  return true;
}

const compareMaybe = (a: string | number | undefined, b: string | number | undefined): number => {
  if (a == null && b == null) {
    return 0;
  }
  if (a == null) {
    return 1;
  }
  if (b == null) {
    return -1;
  }
  return a < b ? -1 : a > b ? 1 : 0;
};

/** Sorts a copy; `manual` keeps the given order. Empty values go last in both directions. */
export function sortTasks(ws: Workspace, tasks: Task[], sortBy: ViewConfig['sortBy'] = 'manual', dir: 'asc' | 'desc' = 'asc'): Task[] {
  if (sortBy === 'manual') {
    return [...tasks];
  }
  const key = (t: Task): string | number | undefined => {
    switch (sortBy) {
      case 'due':
        return t.dueOn;
      case 'start':
        return t.startOn;
      case 'assignee':
        return t.assigneeId ? ws.users[t.assigneeId]?.name.toLowerCase() : undefined;
      case 'created':
        return t.createdAt;
      case 'modified':
        return t.modifiedAt;
      case 'likes':
        return -t.likes.length;
      case 'name':
        return t.name.toLowerCase();
      default: {
        const field = ws.customFields[sortBy.slice(6)];
        return field ? fieldSortKey(field, t.values[field.id]) : undefined;
      }
    }
  };
  const sign = dir === 'desc' ? -1 : 1;
  return [...tasks].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka == null || kb == null) {
      return compareMaybe(ka, kb);
    }
    return sign * compareMaybe(ka, kb);
  });
}

function fieldSortKey(field: CustomField, value: FieldValue | undefined): string | number | undefined {
  if (value == null || value === '') {
    return undefined;
  }
  if (field.type === 'enum') {
    const i = field.options.findIndex((o) => o.id === value);
    return i < 0 ? undefined : i;
  }
  return typeof value === 'number' ? value : String(value).toLowerCase();
}

export interface TaskGroup {
  /** Section id, user id, date bucket or option id. */
  key: string;
  /** i18n key or plain text. */
  label: string;
  /** Set when the group is a section: new tasks and drops go there. */
  sectionId?: Id;
  tasks: Task[];
  /** Completed tasks of the section that the filter hides, so an "empty" section can say it is not really empty. */
  hiddenDone?: number;
}

/** Groups top-level tasks of a project for List and Board. */
export function groupTasks(ws: Workspace, project: Project, config: ViewConfig, now = today()): TaskGroup[] {
  const groupBy = config.groupBy ?? 'section';
  const keep = (tasks: Task[]) =>
    sortTasks(
      ws,
      tasks.filter((t) => matchesFilter(ws, t, config.filter, now)),
      config.sortBy,
      config.sortDir,
    );
  if (groupBy === 'section') {
    return sectionsOf(ws, project).map((s) => {
      const all = tasksOf(ws, s);
      const tasks = keep(all);
      const shown = new Set(tasks);
      return { key: s.id, label: s.name, sectionId: s.id, tasks, hiddenDone: all.filter((t) => t.completed && !shown.has(t)).length };
    });
  }
  const all = keep(projectTasks(ws, project.id));
  if (groupBy === 'none') {
    return [{ key: 'all', label: 'views.allTasks', tasks: all }];
  }
  const groups = new Map<string, TaskGroup>();
  const add = (key: string, label: string, task: Task) => {
    const g = groups.get(key) ?? { key, label, tasks: [] };
    g.tasks.push(task);
    groups.set(key, g);
  };
  for (const task of all) {
    if (groupBy === 'assignee') {
      const user = task.assigneeId ? ws.users[task.assigneeId] : undefined;
      add(user?.id ?? 'none', user?.name ?? 'views.noAssignee', task);
    } else if (groupBy === 'completed') {
      add(task.completed ? 'done' : 'open', task.completed ? 'views.completed' : 'views.incomplete', task);
    } else if (groupBy === 'due') {
      const bucket = dueBucket(task.dueOn, now);
      add(bucket, `views.due.${bucket}`, task);
    } else {
      const field = ws.customFields[groupBy.slice(6)];
      const value = field ? task.values[field.id] : undefined;
      const option = field?.options.find((o) => o.id === value);
      add(option?.id ?? 'none', option?.name ?? 'views.noValue', task);
    }
  }
  return [...groups.values()];
}

export type DueBucket = 'overdue' | 'today' | 'tomorrow' | 'this-week' | 'next-week' | 'later' | 'none';

export function dueBucket(due: string | undefined, now = today()): DueBucket {
  if (!due) {
    return 'none';
  }
  if (due < now) {
    return 'overdue';
  }
  if (due === now) {
    return 'today';
  }
  if (due === addDays(now, 1)) {
    return 'tomorrow';
  }
  const week = startOfWeek(now);
  if (due < addDays(week, 7)) {
    return 'this-week';
  }
  if (due < addDays(week, 14)) {
    return 'next-week';
  }
  return 'later';
}

export interface SearchHit {
  kind: 'task' | 'project' | 'user' | 'goal' | 'portfolio' | 'page' | 'tag' | 'team';
  id: Id;
  title: string;
  /** Where it lives, e.g. the project of a task. */
  context?: string;
  completed?: boolean;
  /** A task of the project the search favours. */
  here?: boolean;
}

/** Plain substring search across names: the tasks of `projectId` (with subtasks) first, then best (prefix) hits first; at most `limit` hits of each kind. */
export function searchWorkspace(ws: Workspace, query: string, limit = 30, projectId?: Id): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [];
  }
  const here = new Set(projectId ? projectTasksDeep(ws, projectId).map((t) => t.id) : []);
  const hits: (SearchHit & { score: number })[] = [];
  const consider = (hit: SearchHit, ...texts: string[]) => {
    let best = Infinity;
    for (const text of texts) {
      const i = text.toLowerCase().indexOf(q);
      if (i >= 0) {
        best = Math.min(best, i === 0 ? 0 : i + 10);
      }
    }
    if (best < Infinity) {
      hits.push({ ...hit, score: best + (hit.completed ? 50 : 0) });
    }
  };
  for (const p of Object.values(ws.projects)) {
    if (p.kind === 'project') {
      consider({ kind: 'project', id: p.id, title: p.name }, p.name);
    }
  }
  for (const t of Object.values(ws.tasks)) {
    const project = taskProjects(ws, t)[0];
    // "#123" (or "123") finds the task with that number
    consider(
      { kind: 'task', id: t.id, title: t.name, context: project?.name, completed: t.completed, here: here.has(t.id) },
      t.name,
      t.number ? `#${t.number}` : '',
    );
  }
  for (const u of Object.values(ws.users)) {
    consider({ kind: 'user', id: u.id, title: u.name, context: u.email }, u.name, u.email);
  }
  for (const g of Object.values(ws.goals)) {
    consider({ kind: 'goal', id: g.id, title: g.name, context: g.timePeriod }, g.name);
  }
  for (const p of Object.values(ws.portfolios)) {
    consider({ kind: 'portfolio', id: p.id, title: p.name }, p.name);
  }
  for (const p of Object.values(ws.pages)) {
    consider({ kind: 'page', id: p.id, title: p.title }, p.title, p.content.slice(0, 2000));
  }
  for (const t of Object.values(ws.tags)) {
    consider({ kind: 'tag', id: t.id, title: t.name }, t.name);
  }
  for (const t of Object.values(ws.teams)) {
    consider({ kind: 'team', id: t.id, title: t.name }, t.name);
  }
  // the limit counts per kind, so thousands of tasks never push the projects out
  const count: Partial<Record<SearchHit['kind'], number>> = {};
  return hits
    .sort((a, b) => Number(!!b.here) - Number(!!a.here) || a.score - b.score || a.title.localeCompare(b.title))
    .filter((h) => (count[h.kind] = (count[h.kind] ?? 0) + 1) <= limit)
    .map(({ score: _score, ...hit }) => hit);
}

/** A field value as text, e.g. for CSV export, cards and the AI. */
export function fieldText(ws: Workspace, field: CustomField, value: FieldValue | undefined): string {
  if (value == null || value === '') {
    return '';
  }
  switch (field.type) {
    case 'enum':
      return field.options.find((o) => o.id === value)?.name ?? '';
    case 'multi_enum':
      return (Array.isArray(value) ? value : [])
        .map((id) => field.options.find((o) => o.id === id)?.name)
        .filter(Boolean)
        .join(', ');
    case 'people':
      return (Array.isArray(value) ? value : [])
        .map((id) => ws.users[id]?.name)
        .filter(Boolean)
        .join(', ');
    case 'checkbox':
      return value ? '✓' : '';
    case 'percent':
      return `${Number(value).toFixed(field.precision)} %`;
    case 'currency':
      return `${Number(value).toFixed(field.precision)} ${field.currency ?? '€'}`;
    case 'number':
      return Number(value).toFixed(field.precision);
    default:
      return String(value);
  }
}

/** Tasks assigned to `userId` that are open, sorted by due date. */
export const assignedTo = (ws: Workspace, userId: Id): Task[] =>
  sortTasks(
    ws,
    Object.values(ws.tasks).filter((t) => t.assigneeId === userId && !t.completed),
    'due',
  );
