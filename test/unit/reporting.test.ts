import { describe, expect, it } from 'vitest';
import { aggregate, burnSeries, chartTasks, scopeOf, total } from '@/plugins/builtin/reporting/aggregate';
import { createField, createProjectEntity, createSection, createTaskEntity, createWorkspace, newId } from '@/workspace/schema';
import type { Chart, Workspace } from '@/workspace/types';

const NOW = '2026-12-01';

function setup() {
  const ws = createWorkspace('T');
  const me = ws.meId;
  const p = createProjectEntity('P', me);
  const todo = createSection(p.id, 'To do');
  const done = createSection(p.id, 'Done');
  p.sectionIds = [todo.id, done.id];
  Object.assign(ws.projects, { [p.id]: p });
  Object.assign(ws.sections, { [todo.id]: todo, [done.id]: done });
  const points = createField('Points', 'number');
  const prio = createField('Priority', 'enum', { options: [{ id: 'hi', name: 'High', color: 'red', enabled: true }] });
  ws.customFields[points.id] = points;
  ws.customFields[prio.id] = prio;
  const add = (name: string, section: typeof todo, init: Parameters<typeof createTaskEntity>[2] = {}) => {
    const t = createTaskEntity(name, me, {
      memberships: [{ projectId: p.id, sectionId: section.id }],
      createdAt: '2026-11-02T10:00:00Z',
      ...init,
    });
    ws.tasks[t.id] = t;
    section.taskIds.push(t.id);
    return t;
  };
  const a = add('A', todo, { assigneeId: me, values: { [points.id]: 3, [prio.id]: 'hi' }, estimateMinutes: 90 });
  add('B', todo, { values: { [points.id]: 5 } });
  const c = add('C', done, { assigneeId: me, completed: true, completedAt: '2026-11-25T09:00:00Z', values: { [points.id]: 2 } });
  ws.timeEntries.e1 = { id: 'e1', taskId: a.id, userId: me, minutes: 30, date: '2026-11-30' };
  ws.timeEntries.e2 = { id: 'e2', taskId: c.id, userId: me, minutes: 45, date: '2026-11-24' };
  return { ws, p, todo, done, points, prio, a, c };
}

const chart = (init: Partial<Chart>): Chart => ({
  id: 'x',
  title: 'x',
  kind: 'column',
  source: 'tasks',
  groupBy: 'section',
  measure: 'count',
  ...init,
});
const pick = (ws: Workspace, c: Chart) => aggregate(ws, c, undefined, NOW).map((b) => [b.label, b.value]);

describe('reporting aggregation', () => {
  it('counts incomplete tasks by section, in section order', () => {
    const { ws } = setup();
    expect(pick(ws, chart({ filter: { completion: 'incomplete' } }))).toEqual([['To do', 2]]);
    expect(pick(ws, chart({}))).toEqual([
      ['To do', 2],
      ['Done', 1],
    ]);
  });

  it('groups by assignee and enum field, sums and averages a number field', () => {
    const { ws, points, prio } = setup();
    expect(pick(ws, chart({ groupBy: 'assignee', measure: `sum:${points.id}` }))).toEqual([
      ['Me', 5],
      ['views.noAssignee', 5],
    ]);
    expect(pick(ws, chart({ groupBy: `field:${prio.id}` }))).toEqual([
      ['views.noValue', 2],
      ['High', 1],
    ]);
    expect(total(ws, chart({ measure: `avg:${points.id}` }), undefined, NOW)).toBeCloseTo(10 / 3);
    expect(total(ws, chart({ measure: 'minutes' }), undefined, NOW)).toBe(90);
  });

  it('keeps the task ids of each bucket for drill-down', () => {
    const { ws, c } = setup();
    const [doneBucket] = aggregate(ws, chart({ groupBy: 'completed', filter: { completion: 'completed' } }), undefined, NOW);
    expect(doneBucket?.ids).toEqual([c.id]);
  });

  it('time source: minutes by week', () => {
    const { ws } = setup();
    expect(pick(ws, chart({ source: 'time', groupBy: 'week', measure: 'minutes' }))).toEqual([
      ['2026-11-23', 45],
      ['2026-11-30', 30],
    ]);
  });

  it('scopes to a project or a portfolio, and burn-up counts scope and done per week', () => {
    const { ws, p } = setup();
    const pf = newId();
    ws.portfolios[pf] = {
      id: pf,
      name: 'F',
      color: 'blue',
      ownerId: ws.meId,
      memberIds: [],
      items: [`project:${p.id}`],
      customFieldIds: [],
      privacy: 'public',
      createdAt: '',
    };
    expect(scopeOf(ws, { type: 'portfolio', id: pf })).toEqual([p.id]);
    expect(chartTasks(ws, chart({}), ['nothing'], NOW)).toEqual([]);
    const series = burnSeries(ws, chart({ kind: 'burnup' }), [p.id], NOW, 2);
    expect(series).toEqual([
      { date: '2026-11-17', total: 3, done: 0 },
      { date: '2026-11-24', total: 3, done: 0 },
      { date: '2026-12-01', total: 3, done: 1 },
    ]);
  });
});
