import { describe, expect, it } from 'vitest';
import {
  conditionHolds,
  planAction,
  roundRobin,
  rulesForEvent,
  scheduleDue,
  timeMatches,
  triggerMatches,
  ROUND_ROBIN,
} from '@/plugins/builtin/rules/engine';
import { PRESETS, doneSection } from '@/plugins/builtin/rules/presets';
import { addDays, today } from '@/shared/dates';
import { createSection, createTaskEntity, createWorkspace, createProjectEntity } from '@/workspace/schema';
import type { Rule, Workspace } from '@/workspace/types';

function setup() {
  const ws = createWorkspace('Test');
  const project = createProjectEntity('P', ws.meId);
  ws.projects[project.id] = project;
  const [todo, done] = ['To do', 'Done'].map((name) => createSection(project.id, name));
  for (const s of [todo!, done!]) {
    ws.sections[s.id] = s;
    project.sectionIds.push(s.id);
  }
  const task = createTaskEntity('T', ws.meId, { memberships: [{ projectId: project.id, sectionId: todo!.id }] });
  ws.tasks[task.id] = task;
  todo!.taskIds.push(task.id);
  const rule = (init: Partial<Rule>): Rule => {
    const r: Rule = {
      id: `r${Object.keys(ws.rules).length}`,
      projectId: project.id,
      name: 'R',
      enabled: true,
      trigger: { type: 'task-completed' },
      conditions: [],
      actions: [],
      createdById: ws.meId,
      runs: 0,
      ...init,
    };
    ws.rules[r.id] = r;
    return r;
  };
  return { ws: ws as Workspace, project, todo: todo!, done: done!, task, rule };
}

describe('rules engine', () => {
  it('runs the otherwise branch when a check fails, and nothing without one', () => {
    const { ws, task, rule } = setup();
    const event = { type: 'task.completed', taskId: task.id, completed: true } as const;
    const check = { type: 'assignee-is', userId: ws.meId } as const;
    const withElse = rule({
      conditions: [check],
      actions: [{ type: 'add-comment', text: 'mine' }],
      elseActions: [{ type: 'add-comment', text: 'not mine' }],
    } as Partial<Rule>);
    const without = rule({ conditions: [check], actions: [{ type: 'add-comment', text: 'mine' }] } as Partial<Rule>);
    expect(rulesForEvent(ws, event).map((m) => [m.rule.id, m.branch])).toEqual([[withElse.id, 'else']]);
    task.assigneeId = ws.meId;
    expect(rulesForEvent(ws, event).map((m) => [m.rule.id, m.branch])).toEqual([
      [withElse.id, 'then'],
      [without.id, 'then'],
    ]);
  });

  it('matches section moves only for the right section and project', () => {
    const { ws, project, todo, done, task } = setup();
    const trigger = { type: 'task-moved', sectionId: done.id } as const;
    expect(
      triggerMatches(ws, trigger, { type: 'task.moved', taskId: task.id, projectId: project.id, sectionId: done.id }, project.id),
    ).toBe(true);
    expect(
      triggerMatches(ws, trigger, { type: 'task.moved', taskId: task.id, projectId: project.id, sectionId: todo.id }, project.id),
    ).toBe(false);
    expect(triggerMatches(ws, trigger, { type: 'task.completed', taskId: task.id, completed: true }, project.id)).toBe(false);
  });

  it('field-changed with an option checks the new value', () => {
    const { ws, project, task } = setup();
    task.values.f = 'opt-a';
    const event = { type: 'task.fieldChanged', taskId: task.id, fieldId: 'f' } as const;
    expect(triggerMatches(ws, { type: 'field-changed', fieldId: 'f', optionId: 'opt-a' }, event, project.id)).toBe(true);
    expect(triggerMatches(ws, { type: 'field-changed', fieldId: 'f', optionId: 'opt-b' }, event, project.id)).toBe(false);
    expect(triggerMatches(ws, { type: 'field-changed', fieldId: 'f' }, event, project.id)).toBe(true);
  });

  it('finds enabled rules of the task’s project whose conditions hold, skipping rules already run', () => {
    const { ws, task, rule } = setup();
    const a = rule({ trigger: { type: 'task-completed' } });
    rule({ trigger: { type: 'task-completed' }, enabled: false });
    const c = rule({ trigger: { type: 'task-completed' }, conditions: [{ type: 'assignee-is', userId: 'someone' }] });
    rule({ trigger: { type: 'task-incomplete' } });
    const event = { type: 'task.completed', taskId: task.id, completed: true } as const;
    expect(rulesForEvent(ws, event).map((m) => m.rule.id)).toEqual([a.id]);
    expect(rulesForEvent(ws, event, new Set([a.id]))).toEqual([]);
    task.assigneeId = 'someone';
    expect(rulesForEvent(ws, event).map((m) => m.rule.id)).toEqual([a.id, c.id]);
  });

  it('checks conditions', () => {
    const { ws, project, todo, task } = setup();
    expect(conditionHolds(ws, task, { type: 'section-is', sectionId: todo.id }, project.id)).toBe(true);
    expect(conditionHolds(ws, task, { type: 'is-subtask', value: false }, project.id)).toBe(true);
    expect(conditionHolds(ws, task, { type: 'due-is', value: 'unset' }, project.id)).toBe(true);
    task.dueOn = addDays(today(), -1);
    expect(conditionHolds(ws, task, { type: 'due-is', value: 'overdue' }, project.id)).toBe(true);
    expect(conditionHolds(ws, task, { type: 'assignee-is', userId: null }, project.id)).toBe(true);
  });

  it('fires overdue and due-soon once per task and due date', () => {
    const { ws, task, rule } = setup();
    const overdue = rule({ trigger: { type: 'overdue' } });
    const soon = rule({ trigger: { type: 'due-soon', days: 2 } });
    task.dueOn = addDays(today(), 1);
    let r = timeMatches(ws, new Date(), new Set(), {});
    expect(r.matches.map((m) => m.rule.id)).toEqual([soon.id]);
    r = timeMatches(ws, new Date(), new Set(r.keys), {});
    expect(r.matches).toEqual([]);
    task.dueOn = addDays(today(), -3);
    expect(timeMatches(ws, new Date(), new Set(), {}).matches.map((m) => m.rule.id)).toEqual([overdue.id]);
  });

  it('runs schedules once per period after their time', () => {
    const trigger = { type: 'schedule', every: 'day', at: '09:00' } as const;
    const morning = new Date(2026, 11, 1, 8, 0);
    const later = new Date(2026, 11, 1, 10, 0);
    expect(scheduleDue(trigger, undefined, morning)).toBe(false);
    expect(scheduleDue(trigger, undefined, later)).toBe(true);
    expect(scheduleDue(trigger, '2026-12-01', later)).toBe(false);
    expect(scheduleDue({ ...trigger, every: 'week' }, '2026-11-26', later)).toBe(false);
    expect(scheduleDue({ ...trigger, every: 'week' }, '2026-11-24', later)).toBe(true);
  });

  it('assigns round robin in turn', () => {
    const first = roundRobin(['a', 'b', 'c'], 0);
    const second = roundRobin(['a', 'b', 'c'], first.next);
    const wrapped = roundRobin(['a', 'b', 'c'], 3);
    expect([first.userId, second.userId, wrapped.userId]).toEqual(['a', 'b', 'a']);
    expect(roundRobin([], 2).userId).toBeUndefined();
  });

  it('plans actions as core commands', () => {
    const now = '2026-12-01';
    expect(planAction({ type: 'set-due', daysFromNow: 3 }, 't', { today: now, taskName: 'T' })).toEqual([
      { command: 'task.update', params: { id: 't', dueOn: '2026-12-04' } },
    ]);
    expect(planAction({ type: 'set-assignee', userId: ROUND_ROBIN }, 't', { today: now, taskName: 'T', assignee: 'u' })).toEqual([
      { command: 'task.update', params: { id: 't', assigneeId: 'u' } },
    ]);
    expect(planAction({ type: 'add-subtasks', names: ['a', ' ', 'b'] }, 't', { today: now, taskName: 'T' })).toHaveLength(2);
    expect(planAction({ type: 'notify', text: 'hi' }, 't', { today: now, taskName: 'T' })).toEqual([{ toast: 'hi' }]);
  });

  it('builds eight presets with the Done section', () => {
    const { ws, project, done } = setup();
    expect(PRESETS).toHaveLength(8);
    expect(doneSection(ws, project.id)).toBe(done.id);
    const draft = PRESETS[0]!.build(ws, project.id, (k) => k);
    expect(draft.trigger).toEqual({ type: 'task-moved', sectionId: done.id });
  });
});
