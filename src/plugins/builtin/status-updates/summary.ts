import { dates, queries, type Color, type Id, type StatusColor, type Workspace } from '@/plugin-api';

/** Status colours as label colours, for chips. */
export const STATUS_COLORS: Record<StatusColor, Color> = {
  on_track: 'green',
  at_risk: 'yellow',
  off_track: 'red',
  on_hold: 'blue',
  complete: 'blue-green',
  achieved: 'green',
  partial: 'yellow-orange',
  missed: 'red',
  dropped: 'cool-gray',
};

/** The colours offered for projects (goals use achieved / partial / missed / dropped too). */
export const PROJECT_STATUSES: StatusColor[] = ['on_track', 'at_risk', 'off_track', 'on_hold', 'complete'];

export interface SummaryLabels {
  summary: string;
  done: string;
  next: string;
  blockers: string;
  /** The numbers line, e.g. "3 completed this week, 1 overdue, 12 open". */
  numbers: (n: { done: number; overdue: number; open: number }) => string;
}

const LIMIT = 8;
const list = (names: string[]) =>
  names.length
    ? names
        .slice(0, LIMIT)
        .map((n) => `- ${n}`)
        .join('\n')
    : '- ';

/** The empty template: one heading per section. */
export const statusTemplate = (l: SummaryLabels): string =>
  `## ${l.summary}\n\n\n## ${l.done}\n- \n\n## ${l.next}\n- \n\n## ${l.blockers}\n- \n`;

/**
 * A first draft from the project's data: completed this week, overdue (as blockers), upcoming milestones and tasks due
 * in the next 7 days.
 */
export function draftSummary(ws: Workspace, projectId: Id, l: SummaryLabels, now = dates.today()): string {
  const tasks = queries.projectTasks(ws, projectId);
  const weekStart = dates.startOfWeek(now);
  const doneThisWeek = tasks.filter((t) => t.completed && t.completedAt && dates.today(new Date(t.completedAt)) >= weekStart);
  const overdue = tasks.filter((t) => queries.isOverdue(t, now));
  const open = tasks.filter((t) => !t.completed);
  const inAWeek = dates.addDays(now, 7);
  const upcoming = open
    .filter((t) => t.dueOn && t.dueOn >= now && (t.type === 'milestone' || t.dueOn <= inAWeek))
    .sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))
    .map((t) => `${t.type === 'milestone' ? '◆ ' : ''}${t.name} (${t.dueOn})`);
  return [
    `## ${l.summary}\n${l.numbers({ done: doneThisWeek.length, overdue: overdue.length, open: open.length })}`,
    `## ${l.done}\n${list(doneThisWeek.map((t) => t.name))}`,
    `## ${l.next}\n${list(upcoming)}`,
    `## ${l.blockers}\n${list(overdue.map((t) => `${t.name} (${t.dueOn})`))}`,
  ].join('\n\n');
}
