import { describe, expect, it } from 'vitest';
import { dailyBrief, pageTip, suggest } from '@/plugins/builtin/guide/suggest';
import { addDays } from '@/shared/dates';
import { createDemoWorkspace } from '../fixtures/demoWorkspace';

const NOW = '2026-12-01';

describe('Ovi', () => {
  it('offers to move overdue tasks to today, once per day', () => {
    const ws = createDemoWorkspace('Demo', NOW);
    for (const t of Object.values(ws.tasks).slice(0, 4)) {
      Object.assign(t, { assigneeId: ws.meId, completed: false, dueOn: addDays(NOW, -3) });
    }
    const s = suggest({ ws, path: '/home', recentCreated: [], skip: new Set(), now: NOW });
    expect(s?.text).toBe('overdue');
    expect(s?.action?.command).toBe('task.bulkUpdate');
    expect(suggest({ ws, path: '/home', recentCreated: [], skip: new Set([s!.id]), now: NOW })?.text).not.toBe('overdue');
  });

  it('notices several new tasks without an assignee', () => {
    const ws = createDemoWorkspace('Demo', NOW);
    const ids = Object.values(ws.tasks)
      .filter((t) => !t.parentId)
      .slice(0, 3)
      .map((t) => {
        t.assigneeId = undefined;
        return t.id;
      });
    expect(suggest({ ws, path: '/projects/x', recentCreated: ids, skip: new Set(['overdue']), now: NOW })?.text).toBe('unassigned');
  });

  it('knows the pages and builds a daily brief', () => {
    expect(pageTip('/projects/abc/board')).toBe('board');
    expect(pageTip('/my-tasks')).toBe('myTasks');
    const brief = dailyBrief(createDemoWorkspace('Demo', NOW), NOW);
    expect(brief.today.length + brief.soon.length + brief.overdue.length).toBeGreaterThan(0);
  });
});
