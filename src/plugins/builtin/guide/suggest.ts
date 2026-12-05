import { dates, queries, type Workspace } from '@/plugin-api';

/**
 * What Ovi notices on his own – the "It looks like you're …" moments – as pure functions over the workspace and the open
 * page. Each suggestion has a stable `id` (shown at most once per day, never again after "don't show again") and an
 * optional action: a command Ovi runs when the user says yes.
 */
export interface Suggestion {
  id: string;
  /** i18n key below `guide.suggest.` plus params. */
  text: string;
  params?: Record<string, string | number>;
  action?: { label: string; command: string; params?: unknown };
}

export interface SuggestContext {
  ws: Workspace;
  path: string;
  /** Tasks created in the last few minutes by me (ids). */
  recentCreated: string[];
  /** Suggestion ids that may not show (seen today or muted). */
  skip: ReadonlySet<string>;
  now?: string;
}

const PAGE_TIPS: [RegExp, string][] = [
  [/^\/projects\/[^/]+\/board/, 'board'],
  [/^\/projects\/[^/]+\/(timeline|gantt)/, 'timeline'],
  [/^\/projects\/[^/]+\/calendar/, 'calendar'],
  [/^\/projects\/[^/]+/, 'list'],
  [/^\/my-tasks/, 'myTasks'],
  [/^\/inbox/, 'inbox'],
  [/^\/home/, 'home'],
  [/^\/goals/, 'goals'],
  [/^\/portfolios/, 'portfolios'],
  [/^\/rules/, 'rules'],
  [/^\/pages/, 'pages'],
];

/** A short explanation of the open page (for the bubble when the user asks "what can I do here?"). */
export function pageTip(path: string): string | undefined {
  return PAGE_TIPS.find(([re]) => re.test(path))?.[1];
}

/** The most useful suggestion right now, or none. Order = priority. */
export function suggest({ ws, path, recentCreated, skip, now = dates.today() }: SuggestContext): Suggestion | undefined {
  const me = ws.meId;
  const mine = Object.values(ws.tasks).filter((t) => t.assigneeId === me && !t.completed);
  const candidates: Suggestion[] = [];

  const overdue = mine.filter((t) => queries.isOverdue(t, now));
  if (overdue.length >= 3) {
    candidates.push({
      id: `overdue:${now}`,
      text: 'overdue',
      params: { n: overdue.length },
      action: {
        label: 'guide.actions.moveToToday',
        command: 'task.bulkUpdate',
        params: { ids: overdue.map((t) => t.id), changes: { dueOn: now } },
      },
    });
  }

  const unassigned = recentCreated.map((id) => ws.tasks[id]).filter((t) => t && !t.assigneeId && !t.parentId && t.name);
  if (unassigned.length >= 3) {
    candidates.push({
      id: `unassigned:${unassigned.map((t) => t!.id).join(',')}`,
      text: 'unassigned',
      params: { n: unassigned.length },
      action: {
        label: 'guide.actions.assignToMe',
        command: 'task.bulkUpdate',
        params: { ids: unassigned.map((t) => t!.id), changes: { assigneeId: me } },
      },
    });
  }

  const noDate = recentCreated
    .map((id) => ws.tasks[id])
    .filter((t) => t && !t.dueOn && /\b(tomorrow|today|morgen|heute|monday|friday|montag|freitag)\b/i.test(t.name));
  if (noDate.length) {
    candidates.push({
      id: `dateword:${noDate[0]!.id}`,
      text: 'dateWord',
      action: { label: 'guide.actions.showQuickAdd', command: 'task.quickAdd' },
    });
  }

  const projectId = /^\/projects\/([^/?]+)/.exec(path)?.[1];
  const project = projectId ? ws.projects[projectId] : undefined;
  if (project) {
    const tasks = queries.projectTasks(ws, project.id);
    const status = project.statusId ? ws.statusUpdates[project.statusId] : undefined;
    const staleDays = status ? dates.daysBetween(status.createdAt.slice(0, 10), now) : Infinity;
    if (tasks.length >= 5 && staleDays > 7) {
      candidates.push({
        id: `status:${project.id}:${now}`,
        text: 'statusStale',
        params: { project: project.name },
        action: { label: 'guide.actions.postStatus', command: 'status.open', params: { projectId: project.id } },
      });
    }
    if (tasks.length >= 8 && project.sectionIds.length === 1) {
      candidates.push({
        id: `sections:${project.id}`,
        text: 'sections',
        action: { label: 'guide.actions.addSection', command: 'section.create', params: { projectId: project.id, name: 'Next' } },
      });
    }
    const blocked = tasks.filter((t) => !t.completed && queries.openBlockers(ws, t).some((b) => queries.isOverdue(b, now)));
    if (blocked.length) {
      candidates.push({
        id: `blocked:${project.id}:${now}`,
        text: 'blocked',
        params: { n: blocked.length, project: project.name },
        action: { label: 'guide.actions.openFirst', command: 'task.open', params: { id: blocked[0]!.id } },
      });
    }
  }

  const dueToday = mine.filter((t) => t.dueOn === now);
  if (dueToday.length && path.startsWith('/home')) {
    candidates.push({
      id: `today:${now}`,
      text: 'dueToday',
      params: { n: dueToday.length },
      action: { label: 'guide.actions.openMyTasks', command: 'nav.myTasks' },
    });
  }

  return candidates.find((c) => !skip.has(c.id) && !skip.has(c.text));
}

/** The daily brief: what needs me today. */
export function dailyBrief(ws: Workspace, now = dates.today()) {
  const mine = Object.values(ws.tasks).filter((t) => t.assigneeId === ws.meId && !t.completed);
  return {
    overdue: mine.filter((t) => queries.isOverdue(t, now)),
    today: mine.filter((t) => t.dueOn === now),
    soon: mine.filter((t) => !!t.dueOn && t.dueOn > now && t.dueOn <= dates.addDays(now, 3)),
    waiting: mine.filter((t) => queries.openBlockers(ws, t).length > 0),
    approvals: mine.filter((t) => t.type === 'approval' && t.approvalStatus === 'pending'),
  };
}

/** Keyboard tips, one per day (i18n keys below `guide.keys.`). */
export const KEY_TIPS = ['palette', 'quickAdd', 'assignMe', 'complete', 'sidebar', 'fullscreen', 'commands', 'undo', 'ai'] as const;

export const tipOfDay = (now = dates.today()): (typeof KEY_TIPS)[number] => KEY_TIPS[Number(now.replaceAll('-', '')) % KEY_TIPS.length]!;
