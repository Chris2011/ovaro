import {
  dates,
  queries,
  type DomainEvent,
  type FieldValue,
  type Id,
  type Rule,
  type RuleAction,
  type RuleCondition,
  type RuleTrigger,
  type Task,
  type Workspace,
} from '@/plugin-api';

/**
 * The pure part of the rules engine: which rules an event (or the clock) fires, whether their conditions hold, and
 * which commands their actions become. No side effects – `index.ts` runs the planned steps through commands.
 */

/** Rules that fire rules: deeper chains are dropped. */
export const MAX_DEPTH = 3;
export const MAX_ACTIONS = 20;
/** `set-assignee` with this user id picks the project members in turn. */
export const ROUND_ROBIN = 'round-robin';

export const TRIGGER_TYPES = [
  'task-added',
  'task-moved',
  'task-completed',
  'task-incomplete',
  'assignee-changed',
  'due-changed',
  'field-changed',
  'tag-added',
  'comment-added',
  'approval-changed',
  'form-submitted',
  'overdue',
  'due-soon',
  'schedule',
] as const satisfies readonly RuleTrigger['type'][];
export const CONDITION_TYPES = [
  'assignee-is',
  'field-is',
  'tag-is',
  'section-is',
  'is-subtask',
  'due-is',
] as const satisfies readonly RuleCondition['type'][];
export const ACTION_TYPES = [
  'move-to-section',
  'set-assignee',
  'set-due',
  'set-field',
  'complete',
  'add-tag',
  'add-to-project',
  'add-comment',
  'add-followers',
  'add-subtasks',
  'apply-task-template',
  'notify',
  'ai',
] as const satisfies readonly RuleAction['type'][];

export const TIME_TRIGGERS: RuleTrigger['type'][] = ['overdue', 'due-soon', 'schedule'];

/** A rule to run on a task. */
export interface Match {
  rule: Rule;
  taskId: Id;
  /** `else`: the conditions did not hold and the rule has "otherwise" actions. */
  branch: 'then' | 'else';
}

/** The task an event is about. */
export function eventTaskId(event: DomainEvent): Id | undefined {
  return 'taskId' in event ? event.taskId : undefined;
}

/** The task sits in the project (itself or through a parent task). */
export function inProject(ws: Workspace, task: Task, projectId: Id): boolean {
  return [task, ...queries.ancestors(ws, task)].some((t) => t.memberships.some((m) => m.projectId === projectId));
}

function fieldHas(value: FieldValue | undefined, wanted: FieldValue): boolean {
  if (Array.isArray(value)) {
    return Array.isArray(wanted) ? wanted.every((w) => value.includes(w)) : value.includes(String(wanted));
  }
  if (typeof value === 'number' && wanted !== null && wanted !== '') {
    return value === Number(wanted);
  }
  return (value ?? null) === (wanted === '' ? null : wanted);
}

/** Does `event` fire `trigger` of a rule in `projectId`? Time-based triggers never fire on events. */
export function triggerMatches(ws: Workspace, trigger: RuleTrigger, event: DomainEvent, projectId: Id): boolean {
  switch (trigger.type) {
    case 'task-added':
      return (
        (event.type === 'task.created' || event.type === 'task.addedToProject') &&
        event.projectId === projectId &&
        (!trigger.sectionId || event.sectionId === trigger.sectionId)
      );
    case 'task-moved':
      return event.type === 'task.moved' && event.projectId === projectId && event.sectionId === trigger.sectionId;
    case 'task-completed':
      return event.type === 'task.completed' && event.completed;
    case 'task-incomplete':
      return event.type === 'task.completed' && !event.completed;
    case 'assignee-changed':
      return event.type === 'task.assigned';
    case 'due-changed':
      return event.type === 'task.dueChanged';
    case 'field-changed':
      return (
        event.type === 'task.fieldChanged' &&
        event.fieldId === trigger.fieldId &&
        (!trigger.optionId || fieldHas(ws.tasks[event.taskId]?.values[trigger.fieldId], trigger.optionId))
      );
    case 'tag-added':
      return event.type === 'task.tagAdded' && (!trigger.tagId || event.tagId === trigger.tagId);
    case 'comment-added':
      return event.type === 'comment.added' && !!event.taskId;
    case 'approval-changed':
      return event.type === 'task.approval' && (!trigger.status || event.status === trigger.status);
    case 'form-submitted':
      return event.type === 'form.submitted' && (!trigger.formId || event.formId === trigger.formId);
    default:
      return false;
  }
}

export function conditionHolds(ws: Workspace, task: Task, condition: RuleCondition, projectId: Id, today = dates.today()): boolean {
  switch (condition.type) {
    case 'assignee-is':
      return (task.assigneeId ?? null) === (condition.userId || null);
    case 'field-is':
      return fieldHas(task.values[condition.fieldId], condition.value);
    case 'tag-is':
      return task.tagIds.includes(condition.tagId);
    case 'section-is':
      return queries.sectionOf(ws, task.id, projectId)?.id === condition.sectionId;
    case 'is-subtask':
      return !!task.parentId === condition.value;
    case 'due-is':
      return condition.value === 'set' ? !!task.dueOn : condition.value === 'unset' ? !task.dueOn : queries.isOverdue(task, today);
  }
}

export const conditionsHold = (ws: Workspace, task: Task, rule: Rule, today = dates.today()): boolean =>
  rule.conditions.every((c) => conditionHolds(ws, task, c, rule.projectId, today));

/** Which actions a fired rule runs on a task: "then" when its conditions hold, "else" when they fail and it has some. */
export function branchFor(ws: Workspace, task: Task, rule: Rule, today = dates.today()): Match['branch'] | undefined {
  if (conditionsHold(ws, task, rule, today)) {
    return 'then';
  }
  return rule.conditions.length && rule.elseActions?.length ? 'else' : undefined;
}

const matchOf = (ws: Workspace, task: Task, rule: Rule, today?: string): Match[] => {
  const branch = branchFor(ws, task, rule, today);
  return branch ? [{ rule, taskId: task.id, branch }] : [];
};

/** Enabled rules fired by `event`, skipping `skip` (rules already run for this chain of events). */
export function rulesForEvent(ws: Workspace, event: DomainEvent, skip: ReadonlySet<Id> = new Set()): Match[] {
  const taskId = eventTaskId(event);
  const task = taskId ? ws.tasks[taskId] : undefined;
  if (!task) {
    return [];
  }
  return Object.values(ws.rules)
    .filter((rule) => rule.enabled && !skip.has(rule.id) && inProject(ws, task, rule.projectId))
    .filter((rule) => triggerMatches(ws, rule.trigger, event, rule.projectId))
    .flatMap((rule) => matchOf(ws, task, rule));
}

/** Is a `schedule` trigger due now, given when it last ran (a date)? */
export function scheduleDue(trigger: Extract<RuleTrigger, { type: 'schedule' }>, lastRun: string | undefined, now: Date): boolean {
  const today = dates.today(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (time < (trigger.at || '00:00')) {
    return false;
  }
  if (!lastRun) {
    return true;
  }
  if (trigger.every === 'day') {
    return lastRun < today;
  }
  if (trigger.every === 'week') {
    return dates.daysBetween(lastRun, today) >= 7;
  }
  return dates.addMonths(lastRun, 1) <= today;
}

/**
 * Time-based matches: overdue and due-soon tasks (each once per rule, task and due date – `fired` holds the keys of
 * earlier runs) and schedules that are due (`lastRuns`: rule id → date of the last run). A schedule runs its actions
 * on every open top-level task of the project that passes its conditions.
 */
export function timeMatches(
  ws: Workspace,
  now: Date,
  fired: ReadonlySet<string>,
  lastRuns: Readonly<Record<Id, string>>,
): { matches: Match[]; keys: string[]; scheduled: Id[] } {
  const today = dates.today(now);
  const matches: Match[] = [];
  const keys: string[] = [];
  const scheduled: Id[] = [];
  for (const rule of Object.values(ws.rules)) {
    const trigger = rule.trigger;
    if (!rule.enabled || !TIME_TRIGGERS.includes(trigger.type)) {
      continue;
    }
    if (trigger.type === 'schedule') {
      if (scheduleDue(trigger, lastRuns[rule.id], now)) {
        scheduled.push(rule.id);
        for (const task of queries.projectTasks(ws, rule.projectId)) {
          if (!task.completed) {
            matches.push(...matchOf(ws, task, rule, today));
          }
        }
      }
      continue;
    }
    for (const task of queries.projectTasksDeep(ws, rule.projectId)) {
      if (task.completed || !task.dueOn) {
        continue;
      }
      const hit =
        trigger.type === 'overdue'
          ? task.dueOn < today
          : task.dueOn >= today && dates.daysBetween(today, task.dueOn) <= (trigger.type === 'due-soon' ? trigger.days : 0);
      const key = `${rule.id}:${task.id}:${task.dueOn}`;
      const found = hit && !fired.has(key) ? matchOf(ws, task, rule, today) : [];
      if (found.length) {
        matches.push(...found);
        keys.push(key);
      }
    }
  }
  return { matches, keys, scheduled };
}

/** The next assignee in turn among `memberIds`, from the stored rotation index. */
export function roundRobin(memberIds: readonly Id[], index: number): { userId: Id | undefined; next: number } {
  if (!memberIds.length) {
    return { userId: undefined, next: index };
  }
  const at = ((index % memberIds.length) + memberIds.length) % memberIds.length;
  return { userId: memberIds[at], next: at + 1 };
}

/** One thing an action does: a command, a toast, or the AI. */
export type Step = { command: string; params: Record<string, unknown>; optional?: boolean } | { toast: string };

/** The steps of one action on `taskId`. `assignee` is the round-robin pick when the action asks for it. */
export function planAction(action: RuleAction, taskId: Id, options: { today: string; taskName: string; assignee?: Id }): Step[] {
  const id = taskId;
  switch (action.type) {
    case 'move-to-section':
      return [{ command: 'task.move', params: { id, sectionId: action.sectionId } }];
    case 'set-assignee':
      return [
        { command: 'task.update', params: { id, assigneeId: (action.userId === ROUND_ROBIN ? options.assignee : action.userId) ?? null } },
      ];
    case 'set-due':
      return [
        {
          command: 'task.update',
          params: { id, dueOn: action.daysFromNow == null ? '' : dates.addDays(options.today, action.daysFromNow) },
        },
      ];
    case 'set-field':
      return [{ command: 'task.setField', params: { id, fieldId: action.fieldId, value: action.value } }];
    case 'complete':
      return [{ command: 'task.complete', params: { id, completed: action.value } }];
    case 'add-tag':
      return [{ command: 'task.addTag', params: { id, tagId: action.tagId } }];
    case 'add-to-project':
      return [{ command: 'task.addToProject', params: { id, projectId: action.projectId, sectionId: action.sectionId || undefined } }];
    case 'add-comment':
      return [{ command: 'comment.add', params: { targetType: 'task', targetId: id, text: action.text } }];
    case 'add-followers':
      return action.userIds.map((userId) => ({ command: 'task.follow', params: { id, userId, follow: true } }));
    case 'add-subtasks':
      return action.names.filter((n) => n.trim()).map((name) => ({ command: 'task.create', params: { name: name.trim(), parentId: id } }));
    case 'apply-task-template':
      return [{ command: 'template.applyTask', params: { templateId: action.templateId, taskId: id } }];
    case 'notify':
      return [{ toast: action.text }];
    case 'ai':
      return [
        { command: 'ai-assistant.ask', params: { question: `${action.prompt}\n\nTask: ${options.taskName} (${id})` }, optional: true },
      ];
  }
}
