import { describe, expect, it } from 'vitest';
import { goalProgress, metricPercent, supportingProjects, wouldCycle } from '../../plugins/goals/src/progress';
import { createSection, createTaskEntity, createProjectEntity, createWorkspace, newId } from '@/workspace/schema';
import type { Goal, Workspace } from '@/workspace/types';

function goal(ws: Workspace, init: Partial<Goal> & Pick<Goal, 'metric'>): Goal {
  const id = newId();
  ws.goals[id] = {
    id,
    name: id,
    description: '',
    ownerId: ws.meId,
    timePeriod: '2026',
    supportingProjectIds: [],
    supportingPortfolioIds: [],
    memberIds: [],
    createdAt: '',
    ...init,
  };
  return ws.goals[id]!;
}

/** A project with `done` completed of `total` tasks (one of them with a completed subtask). */
function project(ws: Workspace, done: number, total: number) {
  const p = createProjectEntity('P', ws.meId);
  const s = createSection(p.id, 'S');
  p.sectionIds = [s.id];
  ws.projects[p.id] = p;
  ws.sections[s.id] = s;
  for (let i = 0; i < total; i++) {
    const t = createTaskEntity(`T${i}`, ws.meId, { completed: i < done, memberships: [{ projectId: p.id, sectionId: s.id }] });
    ws.tasks[t.id] = t;
    s.taskIds.push(t.id);
  }
  const first = ws.tasks[s.taskIds[0]!]!;
  const sub = createTaskEntity('Sub', ws.meId, { completed: true, parentId: first.id });
  ws.tasks[sub.id] = sub;
  first.subtaskIds.push(sub.id);
  return p;
}

const manual = (initial: number, current: number, target: number) => ({
  kind: 'number' as const,
  initial,
  current,
  target,
  source: 'manual' as const,
});

describe('goal progress', () => {
  it('manual: where current stands between initial and target, clamped', () => {
    expect(metricPercent(0, 50, 200)).toBe(25);
    expect(metricPercent(100, 80, 60)).toBe(50); // falling target
    expect(metricPercent(0, 300, 200)).toBe(100);
    expect(metricPercent(0, -5, 10)).toBe(0);
    expect(metricPercent(5, 5, 5)).toBe(100);
  });

  it('subgoals: weighted average, default weight 1', () => {
    const ws = createWorkspace('T');
    const parent = goal(ws, { metric: { ...manual(0, 0, 100), source: 'subgoals' } });
    const a = goal(ws, { parentId: parent.id, metric: manual(0, 100, 100) });
    goal(ws, { parentId: parent.id, metric: manual(0, 0, 100) });
    expect(goalProgress(ws, parent)).toBe(50);
    parent.weights = { [a.id]: 3 };
    expect(goalProgress(ws, parent)).toBe(75);
  });

  it('projects: average of project completion; tasks: share of all tasks with subtasks', () => {
    const ws = createWorkspace('T');
    const p1 = project(ws, 1, 2); // 50 %, deep 2/3
    const p2 = project(ws, 0, 4); // 0 %, deep 1/5
    const g = goal(ws, { supportingProjectIds: [p1.id, p2.id], metric: { ...manual(0, 0, 100), source: 'projects' } });
    expect(goalProgress(ws, g)).toBe(25);
    g.metric.source = 'tasks';
    expect(goalProgress(ws, g)).toBe(38); // 3 of 8
  });

  it('portfolios add their projects, nested and without duplicates', () => {
    const ws = createWorkspace('T');
    const p1 = project(ws, 1, 1);
    const p2 = project(ws, 0, 1);
    const inner = newId();
    const outer = newId();
    ws.portfolios[inner] = {
      id: inner,
      name: 'I',
      color: 'blue',
      ownerId: ws.meId,
      memberIds: [],
      items: [`project:${p2.id}`, `portfolio:${outer}`],
      customFieldIds: [],
      privacy: 'public',
      createdAt: '',
    };
    ws.portfolios[outer] = {
      id: outer,
      name: 'O',
      color: 'blue',
      ownerId: ws.meId,
      memberIds: [],
      items: [`project:${p1.id}`, `portfolio:${inner}`],
      customFieldIds: [],
      privacy: 'public',
      createdAt: '',
    };
    const g = goal(ws, {
      supportingProjectIds: [p1.id],
      supportingPortfolioIds: [outer],
      metric: { ...manual(0, 0, 100), source: 'projects' },
    });
    expect(supportingProjects(ws, g).sort()).toEqual([p1.id, p2.id].sort());
    expect(goalProgress(ws, g)).toBe(50);
  });

  it('detects parent loops', () => {
    const ws = createWorkspace('T');
    const a = goal(ws, { metric: manual(0, 0, 1) });
    const b = goal(ws, { parentId: a.id, metric: manual(0, 0, 1) });
    expect(wouldCycle(ws, a.id, b.id)).toBe(true);
    expect(wouldCycle(ws, b.id, a.id)).toBe(false);
  });
});
