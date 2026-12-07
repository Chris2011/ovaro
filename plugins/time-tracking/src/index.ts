import { AppError, dates, newId, persisted, type Id, type Plugin, type TimeEntry, type Workspace } from '@/plugin-api';
import de from './i18n/de.json';
import en from './i18n/en.json';
import PomodoroTimer from './PomodoroTimer.vue';
import TimeSection from './TimeSection.vue';
import TimeTrackingPage from './TimeTrackingPage.vue';
import pkg from '../package.json';

/** The running timer: which task, since when (ISO). */
export type Timer = { taskId: Id; startedAt: string } | null;
/** Budget hours and hourly rate per project id. */
export type Budgets = Record<Id, { hours?: number; rate?: number }>;

const DATE = { type: 'string', description: 'YYYY-MM-DD' } as const;

/**
 * Time tracking (MASTERPLAN 7.15): estimate, timer and time entries on each task; weekly timesheets handed in for
 * approval (locked while submitted or approved; a rejected week opens again); budgets and hourly rates per project; a
 * Pomodoro timer in the corner. The timer and budgets live in plugin storage, the timesheets in the workspace.
 */
export const timeTrackingPlugin: Plugin = {
  manifest: {
    id: 'time-tracking',
    name: 'time-tracking.name',
    description: 'time-tracking.description',
    version: pkg.version,
    icon: pkg.ovaro.icon,
    apiVersion: pkg.ovaro.apiVersion,
    package: 'strategy',
  },
  activate(ctx) {
    ctx.i18n.registerMessages('en', en);
    ctx.i18n.registerMessages('de', de);
    const timer = persisted<Timer>(ctx.storage, 'timer', null);
    const budgets = persisted<Budgets>(ctx.storage, 'budgets', {});
    const mutate = <R>(change: (ws: Workspace) => R): R => ctx.services.get('workspace').mutate(change);
    const need = (ws: Workspace, id: Id): TimeEntry => {
      const entry = ws.timeEntries[id];
      if (!entry) {
        throw new AppError('time-tracking.notFound', `Time entry "${id}" not found`, { id });
      }
      return entry;
    };
    /** A week handed in (submitted or approved) cannot change any more. */
    const unlocked = (ws: Workspace, userId: Id, day: string) => {
      const sheet = ws.timesheets?.[`${userId}:${dates.startOfWeek(day)}`];
      if (sheet && sheet.status !== 'rejected') {
        throw new AppError('time-tracking.locked', 'This week is handed in', { week: sheet.week });
      }
    };
    const minutes = (m: unknown): number => {
      const n = Math.round(Number(m));
      if (!Number.isFinite(n) || n <= 0 || n > 24 * 60) {
        throw new AppError('time-tracking.badMinutes', 'Minutes must be between 1 and 1440', { minutes: String(m) });
      }
      return n;
    };
    const date = (d: string | undefined): string => {
      if (d === undefined) {
        return dates.today();
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        throw new AppError('time-tracking.badDate', 'Dates look like YYYY-MM-DD', { date: d });
      }
      return d;
    };

    ctx.commands.register({
      id: 'time.add',
      title: 'time-tracking.commands.add',
      palette: false,
      undoable: true,
      description: 'Logs time on a task (minutes, default today, for me unless userId is given) and returns the entry id.',
      params: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          minutes: { type: 'integer', minimum: 1, maximum: 1440 },
          date: DATE,
          note: { type: 'string' },
          userId: { type: 'string' },
        },
        required: ['taskId', 'minutes'],
      },
      run: (p: { taskId: Id; minutes: number; date?: string; note?: string; userId?: Id }) =>
        mutate((ws) => {
          if (!ws.tasks[p.taskId]) {
            throw new AppError('time-tracking.noTask', 'Task not found', { id: p.taskId });
          }
          const id = newId();
          const userId = p.userId && ws.users[p.userId] ? p.userId : ws.meId;
          unlocked(ws, userId, date(p.date));
          ws.timeEntries[id] = {
            id,
            taskId: p.taskId,
            userId,
            minutes: minutes(p.minutes),
            date: date(p.date),
            ...(p.note?.trim() ? { note: p.note.trim() } : {}),
          };
          return id;
        }),
    });
    ctx.commands.register({
      id: 'time.update',
      title: 'time-tracking.commands.update',
      palette: false,
      undoable: true,
      description: 'Changes a time entry: minutes, date or note.',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          minutes: { type: 'integer', minimum: 1, maximum: 1440 },
          date: DATE,
          note: { type: 'string' },
        },
        required: ['id'],
      },
      run: (p: { id: Id; minutes?: number; date?: string; note?: string }) =>
        mutate((ws) => {
          const entry = need(ws, p.id);
          unlocked(ws, entry.userId, entry.date);
          if (p.date !== undefined) {
            unlocked(ws, entry.userId, date(p.date));
          }
          if (p.minutes !== undefined) {
            entry.minutes = minutes(p.minutes);
          }
          if (p.date !== undefined) {
            entry.date = date(p.date);
          }
          if (p.note !== undefined) {
            entry.note = p.note.trim() || undefined;
          }
        }),
    });
    ctx.commands.register({
      id: 'time.delete',
      title: 'time-tracking.commands.delete',
      palette: false,
      undoable: true,
      description: 'Deletes a time entry.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) =>
        mutate((ws) => {
          const entry = need(ws, p.id);
          unlocked(ws, entry.userId, entry.date);
          delete ws.timeEntries[p.id];
        }),
    });

    const WEEK = { type: 'string', description: 'Any day of the week (YYYY-MM-DD); the week starts on Monday' } as const;
    const sheetOf = (ws: Workspace, userId: Id, week: string) => ws.timesheets?.[`${userId}:${dates.startOfWeek(date(week))}`];
    ctx.commands.register({
      id: 'timesheet.submit',
      title: 'time-tracking.commands.submit',
      palette: false,
      undoable: true,
      description: 'Hands in my timesheet of a week for approval; its time entries are locked until it is reopened or rejected.',
      params: { type: 'object', properties: { week: WEEK }, required: ['week'] },
      run: (p: { week: string }) =>
        mutate((ws) => {
          const week = dates.startOfWeek(date(p.week));
          const old = sheetOf(ws, ws.meId, week);
          if (old?.status === 'approved') {
            throw new AppError('time-tracking.approved', 'This week is approved already', { week });
          }
          (ws.timesheets ??= {})[`${ws.meId}:${week}`] = {
            userId: ws.meId,
            week,
            status: 'submitted',
            submittedAt: new Date().toISOString(),
          };
        }),
    });
    ctx.commands.register({
      id: 'timesheet.reopen',
      title: 'time-tracking.commands.reopen',
      palette: false,
      undoable: true,
      description: 'Takes my submitted timesheet of a week back (not once it is approved), so its time can change again.',
      params: { type: 'object', properties: { week: WEEK }, required: ['week'] },
      run: (p: { week: string }) =>
        mutate((ws) => {
          const sheet = sheetOf(ws, ws.meId, p.week);
          if (sheet?.status === 'approved') {
            throw new AppError('time-tracking.approved', 'This week is approved already', { week: sheet.week });
          }
          if (sheet) {
            delete ws.timesheets![`${sheet.userId}:${sheet.week}`];
          }
        }),
    });
    ctx.commands.register({
      id: 'timesheet.decide',
      title: 'time-tracking.commands.decide',
      palette: false,
      undoable: true,
      description: "Approves (approve true) or rejects with a note a person's submitted timesheet of a week; a rejected week opens again.",
      params: {
        type: 'object',
        properties: { userId: { type: 'string' }, week: WEEK, approve: { type: 'boolean' }, note: { type: 'string' } },
        required: ['userId', 'week', 'approve'],
      },
      run: (p: { userId: Id; week: string; approve: boolean; note?: string }) =>
        mutate((ws) => {
          const sheet = sheetOf(ws, p.userId, p.week);
          if (!sheet || sheet.status !== 'submitted') {
            throw new AppError('time-tracking.notSubmitted', 'This week is not handed in', { week: p.week });
          }
          Object.assign(sheet, {
            status: p.approve ? 'approved' : 'rejected',
            decidedById: ws.meId,
            decidedAt: new Date().toISOString(),
            ...(p.approve ? {} : { note: p.note?.trim() || undefined }),
          });
        }),
    });
    ctx.commands.register({
      id: 'timesheet.importSubmitted',
      title: 'time-tracking.commands.submit',
      palette: false,
      remote: false,
      // weeks an older version kept as "submitted" in plugin storage: moved once, no undo step
      undoable: 'silent',
      run: (p: { weeks: string[] }) =>
        mutate((ws) => {
          for (const week of p.weeks) {
            (ws.timesheets ??= {})[`${ws.meId}:${week}`] ??= {
              userId: ws.meId,
              week,
              status: 'submitted',
              submittedAt: new Date().toISOString(),
            };
          }
        }),
    });
    void (async () => {
      const old = await ctx.storage.get<string[]>('submittedWeeks', []);
      if (old.length && (await ctx.commands.execute('timesheet.importSubmitted', { weeks: old })).ok) {
        await ctx.storage.set('submittedWeeks', []);
      }
    })();

    ctx.ui.registerTaskSection({ id: 'time', component: TimeSection, props: { ctx, timer }, order: 60 });
    ctx.ui.registerRoute({
      path: '/time-tracking',
      component: TimeTrackingPage,
      props: { ctx, budgets },
      meta: { hub: 'strategy' },
    });
    ctx.ui.registerNavItem({
      id: 'time-tracking',
      hub: 'strategy',
      label: 'time-tracking.name',
      icon: 'timer',
      to: '/time-tracking',
      order: 40,
    });
    ctx.ui.registerCornerItem({ id: 'pomodoro', component: PomodoroTimer, props: { ctx }, order: 10 });
  },
};

export default timeTrackingPlugin;
