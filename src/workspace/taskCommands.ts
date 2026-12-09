import type { CommandRegistry, JsonSchema } from '@/commands/registry';
import { addDays, addMonths, today } from '@/shared/dates';
import { AppError } from '@/shared/errors';
import type { Disposable } from '@/shared/events';
import { insertAt, logActivity, mentionsIn, need, nonEmpty, stamp, touch, without } from './commandKit';
import { domainEvents } from './events';
import { myTasksProject, sectionOf, subtaskSpan } from './queries';
import { shiftPlan } from './schedule';
import { createTaskEntity, newId } from './schema';
import { heightOf, levelOf, subtaskDepth } from './subtaskDepth';
import type { WorkspaceStore } from './workspaceStore';
import type { ApprovalStatus, FieldValue, Id, Recurrence, Task, TaskType, Workspace } from './types';

const ID: JsonSchema = { type: 'string', description: 'Task id' };
const DATE: JsonSchema = { type: 'string', description: 'Date YYYY-MM-DD, or empty to clear' };

export interface CreateTaskParams {
  name: string;
  projectId?: Id;
  sectionId?: Id;
  parentId?: Id;
  assigneeId?: Id;
  dueOn?: string;
  startOn?: string;
  notes?: string;
  type?: TaskType;
  /** Insert after this task in the same section / parent; at the end otherwise. */
  afterId?: Id;
  /** Insert at the top of the section. */
  top?: boolean;
  values?: Record<Id, FieldValue>;
  tagIds?: Id[];
}

export interface UpdateTaskParams {
  id: Id;
  name?: string;
  notes?: string;
  assigneeId?: Id | null;
  dueOn?: string | null;
  dueTime?: string | null;
  startOn?: string | null;
  type?: TaskType;
  approvalStatus?: ApprovalStatus;
  recurrence?: Recurrence | null;
  estimateMinutes?: number | null;
}

/** Puts a task into its assignee's My tasks ("Recently assigned") and takes it out of the previous one. */
export function placeInMyTasks(ws: Workspace, task: Task, previousAssignee?: Id): void {
  if (previousAssignee) {
    const old = myTasksProject(ws, previousAssignee);
    const section = old && sectionOf(ws, task.id, old.id);
    if (section) {
      without(section.taskIds, task.id);
    }
  }
  if (task.assigneeId && !task.parentId) {
    const mine = myTasksProject(ws, task.assigneeId);
    const first = mine && ws.sections[mine.sectionIds[0]!];
    if (mine && first && !sectionOf(ws, task.id, mine.id)) {
      first.taskIds.unshift(task.id);
    }
  }
}

function setAssignee(ws: Workspace, task: Task, assigneeId: Id | undefined): void {
  if (assigneeId && !ws.users[assigneeId]) {
    throw new AppError('users.notFound', 'User not found', { id: assigneeId });
  }
  const previous = task.assigneeId;
  if (previous === assigneeId) {
    return;
  }
  task.assigneeId = assigneeId;
  if (assigneeId && !task.followerIds.includes(assigneeId)) {
    task.followerIds.push(assigneeId);
  }
  placeInMyTasks(ws, task, previous);
  logActivity(ws, { type: 'task', id: task.id }, assigneeId ? 'assigned' : 'unassigned', {
    user: assigneeId ? ws.users[assigneeId]!.name : '',
  });
  domainEvents.emit({ type: 'task.assigned', taskId: task.id, assigneeId, previousId: previous });
}

/** The next due date of a recurring task, from its current due date (or today). */
export function nextOccurrence(rec: Recurrence, from: string): string {
  const n = Math.max(1, rec.interval || 1);
  switch (rec.freq) {
    case 'daily':
      return addDays(from, n);
    case 'weekly': {
      const days = rec.weekdays?.length ? [...rec.weekdays].sort() : undefined;
      if (!days) {
        return addDays(from, 7 * n);
      }
      for (let i = 1; i <= 7 * n; i++) {
        const next = addDays(from, i);
        if (days.includes(new Date(`${next}T00:00`).getDay())) {
          return next;
        }
      }
      return addDays(from, 7 * n);
    }
    case 'monthly':
      return addMonths(from, n);
    case 'yearly':
      return addMonths(from, 12 * n);
    case 'periodically':
      return addDays(today(), rec.afterDays ?? n);
  }
}

/** Removes a task and its subtasks from every list and record. */
function deleteDeep(ws: Workspace, task: Task): void {
  for (const sub of [...task.subtaskIds]) {
    const child = ws.tasks[sub];
    if (child) {
      deleteDeep(ws, child);
    }
  }
  for (const section of Object.values(ws.sections)) {
    without(section.taskIds, task.id);
  }
  if (task.parentId && ws.tasks[task.parentId]) {
    without(ws.tasks[task.parentId]!.subtaskIds, task.id);
  }
  for (const other of Object.values(ws.tasks)) {
    without(other.dependencyIds, task.id);
  }
  for (const [id, story] of Object.entries(ws.stories)) {
    if (story.target.type === 'task' && story.target.id === task.id) {
      delete ws.stories[id];
    }
  }
  for (const [id, entry] of Object.entries(ws.timeEntries)) {
    if (entry.taskId === task.id) {
      delete ws.timeEntries[id];
    }
  }
  delete ws.tasks[task.id];
  domainEvents.emit({ type: 'task.deleted', taskId: task.id });
}

function copyTask(ws: Workspace, source: Task, parentId: Id | undefined, nameSuffix: string): Task {
  const copy: Task = {
    ...(JSON.parse(JSON.stringify(source)) as Task),
    id: newId(),
    name: source.name + nameSuffix,
    parentId,
    subtaskIds: [],
    likes: [],
    completed: false,
    completedAt: undefined,
    completedById: undefined,
    createdAt: stamp(),
    createdById: ws.meId,
    modifiedAt: stamp(),
  };
  ws.tasks[copy.id] = copy;
  for (const sub of source.subtaskIds) {
    const child = ws.tasks[sub];
    if (child) {
      copy.subtaskIds.push(copyTask(ws, child, copy.id, '').id);
    }
  }
  return copy;
}

/** Task commands: create, edit, complete, move, multi-home, follow, like, delete … all undoable. */
export function registerTaskCommands(commands: CommandRegistry, store: WorkspaceStore): Disposable[] {
  const ws = () => store.ws;
  const task = (id: Id) => need(ws(), 'tasks', id);
  /** Refuses a subtask tree that would go deeper than the workspace allows. */
  const checkDepth = (parent: Task, height: number) => {
    const max = subtaskDepth(ws());
    if (levelOf(ws(), parent) + 1 + height > max) {
      throw new AppError('task.tooDeep', 'Too many levels of subtasks', { max });
    }
  };

  const create = (p: CreateTaskParams): Id => {
    const w = ws();
    const name = typeof p?.name === 'string' ? p.name : '';
    const t = createTaskEntity(name, w.meId, {
      notes: p.notes ?? '',
      type: p.type ?? 'task',
      startOn: p.startOn || undefined,
      dueOn: p.dueOn || undefined,
      values: { ...p.values },
      tagIds: [...(p.tagIds ?? [])],
      approvalStatus: p.type === 'approval' ? 'pending' : undefined,
    });
    w.tasks[t.id] = t;
    if (p.parentId) {
      const parent = task(p.parentId);
      checkDepth(parent, 0);
      t.parentId = parent.id;
      insertAt(parent.subtaskIds, t.id, p.afterId ? parent.subtaskIds.indexOf(p.afterId) + 1 : p.top ? 0 : undefined);
    } else if (p.projectId || p.sectionId) {
      const section = p.sectionId ? need(w, 'sections', p.sectionId) : ws().sections[need(w, 'projects', p.projectId).sectionIds[0] ?? ''];
      if (!section) {
        throw new AppError('project.noSection', 'The project has no section');
      }
      const project = need(w, 'projects', section.projectId);
      if (project.kind === 'project') {
        t.memberships.push({ projectId: project.id, sectionId: section.id });
      } else if (!p.assigneeId) {
        // created in My tasks: it is the owner's task
        p = { ...p, assigneeId: project.ownerId };
      }
      insertAt(section.taskIds, t.id, p.afterId ? section.taskIds.indexOf(p.afterId) + 1 : p.top ? 0 : undefined);
    }
    if (p.assigneeId) {
      t.assigneeId = p.assigneeId;
      if (!t.followerIds.includes(p.assigneeId)) {
        t.followerIds.push(p.assigneeId);
      }
      if (!p.parentId) {
        const mine = myTasksProject(w, p.assigneeId);
        const already = mine && sectionOf(w, t.id, mine.id);
        if (!already) {
          placeInMyTasks(w, t);
        }
      }
    }
    logActivity(w, { type: 'task', id: t.id }, 'created');
    domainEvents.emit({
      type: 'task.created',
      taskId: t.id,
      projectId: t.memberships[0]?.projectId,
      sectionId: t.memberships[0]?.sectionId,
    });
    return t.id;
  };

  const update = (p: UpdateTaskParams): void => {
    const w = ws();
    const t = task(p.id);
    const changes: string[] = [];
    if (p.name !== undefined && p.name !== t.name) {
      t.name = p.name;
      changes.push('name');
    }
    if (p.notes !== undefined && p.notes !== t.notes) {
      t.notes = p.notes;
      changes.push('notes');
    }
    if (p.assigneeId !== undefined) {
      setAssignee(w, t, p.assigneeId ?? undefined);
    }
    if (p.dueOn !== undefined && (p.dueOn || undefined) !== t.dueOn) {
      t.dueOn = p.dueOn || undefined;
      if (!t.dueOn) {
        t.dueTime = undefined;
      }
      changes.push('dueOn');
      logActivity(w, { type: 'task', id: t.id }, t.dueOn ? 'dueChanged' : 'dueRemoved', { date: t.dueOn ?? '' });
      domainEvents.emit({ type: 'task.dueChanged', taskId: t.id, dueOn: t.dueOn });
    }
    if (p.dueTime !== undefined) {
      t.dueTime = p.dueTime || undefined;
      changes.push('dueTime');
    }
    if (p.startOn !== undefined && (p.startOn || undefined) !== t.startOn) {
      t.startOn = p.startOn || undefined;
      changes.push('startOn');
    }
    if (p.type && p.type !== t.type) {
      t.type = p.type;
      t.approvalStatus = p.type === 'approval' ? (t.approvalStatus ?? 'pending') : undefined;
      changes.push('type');
      logActivity(w, { type: 'task', id: t.id }, 'typeChanged', { type: p.type });
    }
    if (p.approvalStatus && t.type === 'approval' && p.approvalStatus !== t.approvalStatus) {
      t.approvalStatus = p.approvalStatus;
      t.completed = p.approvalStatus === 'approved' || p.approvalStatus === 'rejected';
      t.completedAt = t.completed ? stamp() : undefined;
      logActivity(w, { type: 'task', id: t.id }, `approval.${p.approvalStatus}`);
      domainEvents.emit({ type: 'task.approval', taskId: t.id, status: p.approvalStatus });
    }
    if (p.recurrence !== undefined) {
      t.recurrence = p.recurrence ?? undefined;
      changes.push('recurrence');
    }
    if (p.estimateMinutes !== undefined) {
      t.estimateMinutes = p.estimateMinutes ?? undefined;
      changes.push('estimate');
    }
    touch(t);
    if (changes.length) {
      domainEvents.emit({ type: 'task.updated', taskId: t.id, changes });
    }
  };

  const complete = (p: { id: Id; completed?: boolean }): boolean => {
    const w = ws();
    const t = task(p.id);
    const value = p.completed ?? !t.completed;
    if (value === t.completed) {
      return value;
    }
    t.completed = value;
    t.completedAt = value ? stamp() : undefined;
    t.completedById = value ? w.meId : undefined;
    touch(t);
    logActivity(w, { type: 'task', id: t.id }, value ? 'completed' : 'reopened');
    domainEvents.emit({ type: 'task.completed', taskId: t.id, completed: value });
    // A recurring task leaves its next occurrence behind: a copy with the next due date.
    if (value && t.recurrence) {
      const next = copyTask(w, t, t.parentId, '');
      next.dueOn = nextOccurrence(t.recurrence, t.dueOn ?? today());
      if (t.startOn && t.dueOn) {
        next.startOn = addDays(next.dueOn, -Math.max(0, Math.round((Date.parse(t.dueOn) - Date.parse(t.startOn)) / 86_400_000)));
      }
      t.recurrence = undefined;
      for (const m of next.memberships) {
        const section = w.sections[m.sectionId];
        if (section) {
          insertAt(section.taskIds, next.id, section.taskIds.indexOf(t.id) + 1);
        }
      }
      if (next.parentId) {
        const parent = w.tasks[next.parentId]!;
        insertAt(parent.subtaskIds, next.id, parent.subtaskIds.indexOf(t.id) + 1);
      }
      placeInMyTasks(w, next);
    }
    return value;
  };

  return [
    commands.register({
      id: 'task.get',
      title: 'commands.taskGet',
      palette: false,
      readOnly: true,
      description: 'A task with its fields, subtasks, dependencies and comments.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        const t = task(p.id);
        return {
          ...t,
          subtasks: t.subtaskIds.map((id) => w.tasks[id]).filter(Boolean),
          comments: Object.values(w.stories).filter((s) => s.target.type === 'task' && s.target.id === t.id && s.kind === 'comment'),
        };
      },
    }),
    commands.register({
      id: 'task.create',
      title: 'commands.taskCreate',
      palette: false,
      undoable: true,
      description: 'Creates a task (in a project section, in My tasks, or as a subtask of parentId). Returns its id.',
      params: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          projectId: { type: 'string', description: 'Project id; the task goes into its first section unless sectionId is given' },
          sectionId: { type: 'string' },
          parentId: { type: 'string', description: 'Make it a subtask of this task' },
          assigneeId: { type: 'string', description: 'User id' },
          dueOn: DATE,
          startOn: DATE,
          notes: { type: 'string', description: 'Description (Markdown)' },
          type: { type: 'string', enum: ['task', 'milestone', 'approval'] },
          afterId: { type: 'string', description: 'Insert after this task' },
          top: { type: 'boolean' },
        },
        required: ['name'],
      },
      run: create,
    }),
    commands.register({
      id: 'task.update',
      title: 'commands.taskUpdate',
      palette: false,
      undoable: true,
      description:
        'Changes fields of a task: name, notes, assignee (null to clear), dates (empty to clear), type, approval status, recurrence, estimate.',
      params: {
        type: 'object',
        properties: {
          id: ID,
          name: { type: 'string' },
          notes: { type: 'string' },
          assigneeId: { type: 'string', description: 'User id, empty to unassign' },
          dueOn: DATE,
          dueTime: { type: 'string', description: 'HH:mm' },
          startOn: DATE,
          type: { type: 'string', enum: ['task', 'milestone', 'approval'] },
          approvalStatus: { type: 'string', enum: ['pending', 'approved', 'rejected', 'changes_requested'] },
          estimateMinutes: { type: 'number' },
        },
        required: ['id'],
      },
      run: (p: UpdateTaskParams) => update({ ...p, assigneeId: p.assigneeId === '' ? null : p.assigneeId }),
    }),
    commands.register({
      id: 'task.createMany',
      title: 'commands.taskCreateMany',
      palette: false,
      undoable: true,
      description:
        'Creates several tasks in one step, in the given order, e.g. from pasted lines: after afterId, in a section or as subtasks of parentId. Returns their ids.',
      params: {
        type: 'object',
        properties: {
          names: { type: 'array', items: { type: 'string' } },
          projectId: { type: 'string' },
          sectionId: { type: 'string' },
          parentId: { type: 'string' },
          afterId: { type: 'string', description: 'The first goes after this task, each next one after the one before' },
        },
        required: ['names'],
      },
      run: (p: { names: string[]; projectId?: Id; sectionId?: Id; parentId?: Id; afterId?: Id }) => {
        let afterId = p.afterId;
        return p.names.map((name) => (afterId = create({ ...p, name, afterId })));
      },
    }),
    commands.register({
      id: 'task.bulkUpdate',
      title: 'commands.taskBulkUpdate',
      palette: false,
      undoable: true,
      description: 'Applies the same changes to several tasks.',
      params: {
        type: 'object',
        properties: { ids: { type: 'array', items: ID }, changes: { type: 'object' } },
        required: ['ids', 'changes'],
      },
      run: (p: { ids: Id[]; changes: Omit<UpdateTaskParams, 'id'> & { completed?: boolean } }) => {
        for (const id of p.ids) {
          const { completed, ...rest } = p.changes;
          update({ ...rest, id });
          if (completed !== undefined) {
            complete({ id, completed });
          }
        }
      },
    }),
    commands.register({
      id: 'task.complete',
      title: 'commands.taskComplete',
      palette: false,
      undoable: true,
      description:
        'Marks a task complete (completed true), incomplete (false) or toggles it (no value). Recurring tasks create their next occurrence.',
      params: { type: 'object', properties: { id: ID, completed: { type: 'boolean' } }, required: ['id'] },
      run: complete,
    }),
    commands.register({
      id: 'task.delete',
      title: 'commands.taskDelete',
      palette: false,
      undoable: true,
      description: 'Deletes a task with its subtasks (undo brings it back).',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => deleteDeep(ws(), task(p.id)),
    }),
    commands.register({
      id: 'task.bulkDelete',
      title: 'commands.taskDelete',
      palette: false,
      undoable: true,
      description: 'Deletes several tasks with their subtasks in one step (undo brings them back).',
      params: { type: 'object', properties: { ids: { type: 'array', items: ID } }, required: ['ids'] },
      run: (p: { ids: Id[] }) => {
        for (const id of p.ids) {
          // gone already when it was a subtask of one before it
          const t = ws().tasks[id];
          if (t) {
            deleteDeep(ws(), t);
          }
        }
      },
    }),
    commands.register({
      id: 'task.duplicate',
      title: 'commands.taskDuplicate',
      palette: false,
      undoable: true,
      description: 'Copies a task with its subtasks, fields and projects. Returns the new id.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        const source = task(p.id);
        const copy = copyTask(w, source, source.parentId, ' (copy)');
        for (const m of copy.memberships) {
          const section = w.sections[m.sectionId];
          if (section) {
            insertAt(section.taskIds, copy.id, section.taskIds.indexOf(source.id) + 1);
          }
        }
        if (copy.parentId) {
          const parent = w.tasks[copy.parentId]!;
          insertAt(parent.subtaskIds, copy.id, parent.subtaskIds.indexOf(source.id) + 1);
        }
        placeInMyTasks(w, copy);
        return copy.id;
      },
    }),
    commands.register({
      id: 'task.move',
      title: 'commands.taskMove',
      palette: false,
      undoable: true,
      description: 'Moves a task to a section (of the same project or My tasks) at an index (end when missing).',
      params: {
        type: 'object',
        properties: { id: ID, sectionId: { type: 'string' }, index: { type: 'integer' } },
        required: ['id', 'sectionId'],
      },
      run: (p: { id: Id; sectionId: Id; index?: number }) => {
        const w = ws();
        const t = task(p.id);
        const target = need(w, 'sections', p.sectionId);
        const project = need(w, 'projects', target.projectId);
        const from = sectionOf(w, t.id, project.id);
        if (from) {
          without(from.taskIds, t.id);
        }
        insertAt(target.taskIds, t.id, p.index);
        if (project.kind === 'project') {
          const membership = t.memberships.find((m) => m.projectId === project.id);
          if (membership) {
            membership.sectionId = target.id;
          } else {
            t.memberships.push({ projectId: project.id, sectionId: target.id });
          }
          if (target.marksComplete && !t.completed) {
            complete({ id: t.id, completed: true });
          }
        }
        if (from?.id !== target.id) {
          logActivity(w, { type: 'task', id: t.id }, 'moved', { section: target.name, project: project.name });
          domainEvents.emit({ type: 'task.moved', taskId: t.id, projectId: project.id, sectionId: target.id });
        }
        touch(t);
      },
    }),
    commands.register({
      id: 'task.addToProject',
      title: 'commands.taskAddToProject',
      palette: false,
      undoable: true,
      description: 'Adds a task to another project as well (multi-homing), into sectionId or the first section.',
      params: {
        type: 'object',
        properties: { id: ID, projectId: { type: 'string' }, sectionId: { type: 'string' } },
        required: ['id', 'projectId'],
      },
      run: (p: { id: Id; projectId: Id; sectionId?: Id }) => {
        const w = ws();
        const t = task(p.id);
        const project = need(w, 'projects', p.projectId);
        if (t.memberships.some((m) => m.projectId === project.id)) {
          return;
        }
        const section = need(w, 'sections', p.sectionId ?? project.sectionIds[0]);
        t.memberships.push({ projectId: project.id, sectionId: section.id });
        section.taskIds.push(t.id);
        if (t.parentId) {
          // a subtask added to a project becomes visible there on its own
          touch(t);
        }
        logActivity(w, { type: 'task', id: t.id }, 'addedToProject', { project: project.name });
        domainEvents.emit({ type: 'task.addedToProject', taskId: t.id, projectId: project.id, sectionId: section.id });
      },
    }),
    commands.register({
      id: 'task.moveToProject',
      title: 'commands.taskMoveToProject',
      palette: false,
      undoable: true,
      description:
        'Moves tasks to another project (into sectionId or its first section, at index or the end). They leave fromProjectId, or all their projects when it is missing; subtasks become top-level tasks there.',
      params: {
        type: 'object',
        properties: {
          ids: { type: 'array', items: ID },
          projectId: { type: 'string' },
          sectionId: { type: 'string' },
          fromProjectId: { type: 'string' },
          index: { type: 'integer' },
        },
        required: ['ids', 'projectId'],
      },
      run: (p: { ids: Id[]; projectId: Id; sectionId?: Id; fromProjectId?: Id; index?: number }) => {
        const w = ws();
        const project = need(w, 'projects', p.projectId);
        const section = need(w, 'sections', p.sectionId ?? project.sectionIds[0]);
        if (project.kind !== 'project' || section.projectId !== project.id) {
          throw new AppError('task.badTarget', 'Tasks can only be moved into a section of a project');
        }
        for (const [i, id] of p.ids.entries()) {
          const t = task(id);
          if (t.parentId) {
            without(w.tasks[t.parentId]?.subtaskIds ?? [], t.id);
            t.parentId = undefined;
          }
          for (const m of t.memberships.filter(
            (x) => x.projectId !== project.id && (!p.fromProjectId || x.projectId === p.fromProjectId),
          )) {
            without(w.sections[m.sectionId]?.taskIds ?? [], t.id);
            t.memberships = t.memberships.filter((x) => x !== m);
          }
          const own = t.memberships.find((m) => m.projectId === project.id);
          if (own) {
            without(w.sections[own.sectionId]?.taskIds ?? [], t.id);
            own.sectionId = section.id;
          } else {
            t.memberships.push({ projectId: project.id, sectionId: section.id });
          }
          insertAt(section.taskIds, t.id, p.index === undefined ? undefined : p.index + i);
          logActivity(w, { type: 'task', id: t.id }, 'moved', { section: section.name, project: project.name });
          domainEvents.emit({ type: 'task.moved', taskId: t.id, projectId: project.id, sectionId: section.id });
          touch(t);
        }
      },
    }),
    commands.register({
      id: 'task.removeFromProject',
      title: 'commands.taskRemoveFromProject',
      palette: false,
      undoable: true,
      description: 'Removes a task from one of its projects (the task itself stays).',
      params: { type: 'object', properties: { id: ID, projectId: { type: 'string' } }, required: ['id', 'projectId'] },
      run: (p: { id: Id; projectId: Id }) => {
        const w = ws();
        const t = task(p.id);
        const m = t.memberships.find((x) => x.projectId === p.projectId);
        if (!m) {
          return;
        }
        t.memberships = t.memberships.filter((x) => x !== m);
        const section = w.sections[m.sectionId];
        if (section) {
          without(section.taskIds, t.id);
        }
        logActivity(w, { type: 'task', id: t.id }, 'removedFromProject', { project: w.projects[p.projectId]?.name ?? '' });
      },
    }),
    commands.register({
      id: 'task.shift',
      title: 'commands.taskShift',
      palette: false,
      undoable: true,
      description:
        'Sets start and/or due date of a task; when its due date moves later, every task waiting for it (transitively) moves by the same days. Returns the ids of the changed tasks.',
      params: { type: 'object', properties: { id: ID, startOn: DATE, dueOn: DATE }, required: ['id'] },
      run: (p: { id: Id; startOn?: string; dueOn?: string }) => {
        if ([p.startOn, p.dueOn].some((d) => d && !/^\d{4}-\d{2}-\d{2}$/.test(d))) {
          throw new AppError('command.failed', 'Invalid date', { detail: 'YYYY-MM-DD' });
        }
        const t = task(p.id);
        const start = p.startOn ?? t.startOn;
        const due = p.dueOn ?? t.dueOn;
        if (start && due && start > due) {
          throw new AppError('task.startAfterDue', 'Start after due date');
        }
        const plan = shiftPlan(ws().tasks, p.id, { startOn: p.startOn, dueOn: p.dueOn });
        for (const [id, next] of Object.entries(plan)) {
          update({ id, startOn: next.startOn ?? '', dueOn: next.dueOn ?? '' });
        }
        return Object.keys(plan);
      },
    }),
    commands.register({
      id: 'task.rollupDates',
      title: 'commands.taskRollupDates',
      palette: false,
      undoable: true,
      description:
        'Sets the start date of a task to the earliest date of its subtasks (all levels) and its due date to the latest. Returns the new dates.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const span = subtaskSpan(ws(), task(p.id));
        if (!span) {
          throw new AppError('task.noSubtaskDates', 'No subtask has a date');
        }
        const dates = { startOn: span.startOn < span.dueOn ? span.startOn : '', dueOn: span.dueOn };
        update({ id: p.id, ...dates });
        return dates;
      },
    }),
    commands.register({
      id: 'task.setParent',
      title: 'commands.taskSetParent',
      palette: false,
      undoable: true,
      description: 'Makes a task a subtask of parentId, or a top-level task again (parentId empty).',
      params: { type: 'object', properties: { id: ID, parentId: { type: 'string' }, index: { type: 'integer' } }, required: ['id'] },
      run: (p: { id: Id; parentId?: Id; index?: number }) => {
        const w = ws();
        const t = task(p.id);
        if (p.parentId) {
          let up: Task | undefined = task(p.parentId);
          while (up) {
            if (up.id === t.id) {
              throw new AppError('task.cycle', 'A task cannot be its own subtask');
            }
            up = up.parentId ? w.tasks[up.parentId] : undefined;
          }
          checkDepth(task(p.parentId), heightOf(w, t));
        }
        if (t.parentId && w.tasks[t.parentId]) {
          without(w.tasks[t.parentId]!.subtaskIds, t.id);
        }
        t.parentId = p.parentId || undefined;
        if (t.parentId) {
          insertAt(task(t.parentId).subtaskIds, t.id, p.index);
          for (const section of Object.values(w.sections)) {
            without(section.taskIds, t.id);
          }
          t.memberships = [];
        }
        touch(t);
      },
    }),
    commands.register({
      id: 'task.setField',
      title: 'commands.taskSetField',
      palette: false,
      undoable: true,
      description: 'Sets a custom field value of a task (enum: option id; multi_enum/people: array of ids; empty/null clears).',
      params: { type: 'object', properties: { id: ID, fieldId: { type: 'string' }, value: {} }, required: ['id', 'fieldId'] },
      run: (p: { id: Id; fieldId: Id; value: FieldValue }) => {
        const w = ws();
        const t = task(p.id);
        const field = need(w, 'customFields', p.fieldId);
        if (field.type === 'enum' && p.value && !field.options.some((o) => o.id === p.value)) {
          throw new AppError('field.invalidOption', 'Unknown option', { field: field.name });
        }
        if (
          ['number', 'currency', 'percent'].includes(field.type) &&
          p.value !== null &&
          p.value !== '' &&
          !Number.isFinite(Number(p.value))
        ) {
          throw new AppError('field.notANumber', 'Not a number', { field: field.name });
        }
        const value =
          p.value === '' || p.value === undefined
            ? null
            : ['number', 'currency', 'percent'].includes(field.type) && p.value !== null
              ? Number(p.value)
              : p.value;
        if (value === null) {
          delete t.values[field.id];
        } else {
          t.values[field.id] = value;
        }
        touch(t);
        logActivity(w, { type: 'task', id: t.id }, 'fieldChanged', { field: field.name });
        domainEvents.emit({ type: 'task.fieldChanged', taskId: t.id, fieldId: field.id });
      },
    }),
    commands.register({
      id: 'task.addTag',
      title: 'commands.taskAddTag',
      palette: false,
      undoable: true,
      description: 'Adds a tag to a task by tagId, or by name (creates the tag when it does not exist).',
      params: { type: 'object', properties: { id: ID, tagId: { type: 'string' }, name: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id; tagId?: Id; name?: string }) => {
        const w = ws();
        const t = task(p.id);
        let tagId = p.tagId;
        if (!tagId) {
          const name = nonEmpty(p.name, 'tag.emptyName');
          tagId = Object.values(w.tags).find((x) => x.name.toLowerCase() === name.toLowerCase())?.id;
          if (!tagId) {
            tagId = newId();
            w.tags[tagId] = { id: tagId, name, color: 'cool-gray' };
          }
        }
        need(w, 'tags', tagId);
        if (!t.tagIds.includes(tagId)) {
          t.tagIds.push(tagId);
          touch(t);
          domainEvents.emit({ type: 'task.tagAdded', taskId: t.id, tagId });
        }
        return tagId;
      },
    }),
    commands.register({
      id: 'task.removeTag',
      title: 'commands.taskRemoveTag',
      palette: false,
      undoable: true,
      description: 'Removes a tag from a task.',
      params: { type: 'object', properties: { id: ID, tagId: { type: 'string' } }, required: ['id', 'tagId'] },
      run: (p: { id: Id; tagId: Id }) => {
        const t = task(p.id);
        without(t.tagIds, p.tagId);
        touch(t);
      },
    }),
    commands.register({
      id: 'task.addDependency',
      title: 'commands.taskAddDependency',
      palette: false,
      undoable: true,
      description: 'Marks task id as blocked by blockedById (waiting on it).',
      params: { type: 'object', properties: { id: ID, blockedById: ID }, required: ['id', 'blockedById'] },
      run: (p: { id: Id; blockedById: Id }) => {
        const w = ws();
        const t = task(p.id);
        task(p.blockedById);
        if (p.id === p.blockedById) {
          throw new AppError('task.cycle', 'A task cannot wait for itself');
        }
        // refuse cycles: blockedBy must not (transitively) wait for t
        const seen = new Set<Id>();
        const stack = [p.blockedById];
        while (stack.length) {
          const cur = stack.pop()!;
          if (cur === t.id) {
            throw new AppError('task.dependencyCycle', 'These tasks would wait for each other');
          }
          if (!seen.has(cur)) {
            seen.add(cur);
            stack.push(...(w.tasks[cur]?.dependencyIds ?? []));
          }
        }
        if (!t.dependencyIds.includes(p.blockedById)) {
          t.dependencyIds.push(p.blockedById);
          touch(t);
          logActivity(w, { type: 'task', id: t.id }, 'dependencyAdded', { task: w.tasks[p.blockedById]!.name });
        }
      },
    }),
    commands.register({
      id: 'task.removeDependency',
      title: 'commands.taskRemoveDependency',
      palette: false,
      undoable: true,
      description: 'Removes a dependency.',
      params: { type: 'object', properties: { id: ID, blockedById: ID }, required: ['id', 'blockedById'] },
      run: (p: { id: Id; blockedById: Id }) => {
        without(task(p.id).dependencyIds, p.blockedById);
      },
    }),
    commands.register({
      id: 'task.follow',
      title: 'commands.taskFollow',
      palette: false,
      undoable: true,
      description: 'Adds (follow true) or removes a collaborator (userId, default: me).',
      params: { type: 'object', properties: { id: ID, userId: { type: 'string' }, follow: { type: 'boolean' } }, required: ['id'] },
      run: (p: { id: Id; userId?: Id; follow?: boolean }) => {
        const w = ws();
        const t = task(p.id);
        const userId = p.userId ?? w.meId;
        need(w, 'users', userId);
        const follow = p.follow ?? !t.followerIds.includes(userId);
        if (follow && !t.followerIds.includes(userId)) {
          t.followerIds.push(userId);
        } else if (!follow) {
          without(t.followerIds, userId);
        }
        return follow;
      },
    }),
    commands.register({
      id: 'task.like',
      title: 'commands.taskLike',
      palette: false,
      undoable: true,
      description: 'Likes a task or takes the like back.',
      params: { type: 'object', properties: { id: ID }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        const t = task(p.id);
        if (t.likes.includes(w.meId)) {
          without(t.likes, w.meId);
        } else {
          t.likes.push(w.meId);
        }
      },
    }),
    commands.register({
      id: 'comment.add',
      title: 'commands.commentAdd',
      palette: false,
      undoable: true,
      description: 'Adds a comment (Markdown; mention people as @[Name](user:<id>)) to a task, project, goal, message or page.',
      params: {
        type: 'object',
        properties: {
          targetType: { type: 'string', enum: ['task', 'project', 'goal', 'portfolio', 'message', 'page'] },
          targetId: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['targetId', 'text'],
      },
      run: (p: { targetType?: 'task' | 'project' | 'goal' | 'portfolio' | 'message' | 'page'; targetId: Id; text: string }) => {
        const w = ws();
        const text = nonEmpty(p.text, 'comment.empty');
        const type = p.targetType ?? 'task';
        const id = newId();
        w.stories[id] = { id, target: { type, id: p.targetId }, kind: 'comment', authorId: w.meId, text, createdAt: stamp(), likes: [] };
        const mentions = mentionsIn(text);
        if (type === 'task') {
          const t = task(p.targetId);
          for (const userId of [w.meId, ...mentions]) {
            if (w.users[userId] && !t.followerIds.includes(userId)) {
              t.followerIds.push(userId);
            }
          }
        }
        domainEvents.emit({ type: 'comment.added', storyId: id, taskId: type === 'task' ? p.targetId : undefined, mentions });
        return id;
      },
    }),
    commands.register({
      id: 'comment.edit',
      title: 'commands.commentEdit',
      palette: false,
      undoable: true,
      description: 'Changes the text of one of my comments.',
      params: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' } }, required: ['id', 'text'] },
      run: (p: { id: Id; text: string }) => {
        const story = need(ws(), 'stories', p.id);
        if (story.authorId !== ws().meId) {
          throw new AppError('comment.notYours', 'Only the author can edit a comment');
        }
        story.text = nonEmpty(p.text, 'comment.empty');
      },
    }),
    commands.register({
      id: 'comment.delete',
      title: 'commands.commentDelete',
      palette: false,
      undoable: true,
      description: 'Deletes a comment.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => {
        need(ws(), 'stories', p.id);
        delete ws().stories[p.id];
      },
    }),
    commands.register({
      id: 'comment.like',
      title: 'commands.commentLike',
      palette: false,
      undoable: true,
      description: 'Likes a comment or takes the like back.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => {
        const w = ws();
        const story = need(w, 'stories', p.id);
        if (story.likes.includes(w.meId)) {
          without(story.likes, w.meId);
        } else {
          story.likes.push(w.meId);
          domainEvents.emit({ type: 'story.liked', storyId: story.id, userId: w.meId });
        }
      },
    }),
    commands.register({
      id: 'comment.pin',
      title: 'commands.commentPin',
      palette: false,
      undoable: true,
      description: 'Pins a comment to the top of the activity feed, or unpins it.',
      params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      run: (p: { id: Id }) => {
        const story = need(ws(), 'stories', p.id);
        story.pinned = !story.pinned;
      },
    }),
  ];
}
