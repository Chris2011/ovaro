import { queries, type Goal, type Id, type Task, type Workspace } from '@/plugin-api';

/**
 * Goal progress in percent (0–100), pure. Sources:
 * - `manual`: where `current` stands between `initial` and `target`,
 * - `subgoals`: weighted average of the sub-goals (`goal.weights`, default 1),
 * - `projects`: average completion of the supporting projects (each project counts the same),
 * - `tasks`: completed share of all tasks (subtasks too) of the supporting projects.
 * Supporting portfolios add their projects (nested portfolios too).
 */
export function goalProgress(ws: Workspace, goal: Goal, seen = new Set<Id>()): number {
  if (seen.has(goal.id)) {
    return 0;
  }
  seen.add(goal.id);
  const m = goal.metric;
  switch (m.source) {
    case 'subgoals': {
      const subs = subGoals(ws, goal.id);
      const total = subs.reduce((n, g) => n + weightOf(goal, g.id), 0);
      return total ? Math.round(subs.reduce((n, g) => n + weightOf(goal, g.id) * goalProgress(ws, g, seen), 0) / total) : 0;
    }
    case 'projects': {
      const ids = supportingProjects(ws, goal);
      return ids.length ? Math.round(ids.reduce((n, id) => n + queries.progress(queries.projectTasks(ws, id)).percent, 0) / ids.length) : 0;
    }
    case 'tasks': {
      const tasks = supportingProjects(ws, goal).flatMap((id) => queries.projectTasksDeep(ws, id));
      const unique = [...new Map(tasks.map((t): [Id, Task] => [t.id, t])).values()];
      return queries.progress(unique).percent;
    }
    default:
      return metricPercent(m.initial, m.current, m.target);
  }
}

/** Where `current` stands between `initial` and `target`, clamped to 0–100 (works for falling targets too). */
export function metricPercent(initial: number, current: number, target: number): number {
  if (target === initial) {
    return current >= target ? 100 : 0;
  }
  return Math.round(Math.min(100, Math.max(0, ((current - initial) / (target - initial)) * 100)));
}

/** The metric value that matches a percentage (for goals whose progress comes from elsewhere). */
export const valueAt = (goal: Goal, percent: number): number =>
  goal.metric.initial + ((goal.metric.target - goal.metric.initial) * percent) / 100;

export const subGoals = (ws: Workspace, id: Id): Goal[] => Object.values(ws.goals).filter((g) => g.parentId === id);

export const weightOf = (goal: Goal, subId: Id): number => goal.weights?.[subId] ?? 1;

/** Project ids that support a goal: its own plus those of its portfolios (nested), without duplicates. */
export function supportingProjects(ws: Workspace, goal: Goal): Id[] {
  const out = new Set(goal.supportingProjectIds.filter((id) => ws.projects[id]));
  const walk = (portfolioId: Id, seen: Set<Id>) => {
    if (seen.has(portfolioId)) {
      return;
    }
    seen.add(portfolioId);
    for (const item of ws.portfolios[portfolioId]?.items ?? []) {
      const [kind, id] = item.split(':') as [string, Id];
      if (kind === 'project' && ws.projects[id]) {
        out.add(id);
      } else if (kind === 'portfolio') {
        walk(id, seen);
      }
    }
  };
  goal.supportingPortfolioIds.forEach((id) => walk(id, new Set()));
  return [...out];
}

/** True when `parentId` is `id` itself or one of its descendants (a cycle). */
export function wouldCycle(ws: Workspace, id: Id, parentId: Id | undefined): boolean {
  for (let p = parentId, n = 0; p && n < 100; p = ws.goals[p]?.parentId, n++) {
    if (p === id) {
      return true;
    }
  }
  return false;
}
