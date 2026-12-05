import {
  dates,
  newId,
  type Color,
  type FieldValue,
  type Id,
  type Privacy,
  type Project,
  type ProjectViewKind,
  type Task,
  type TaskType,
  type Workspace,
} from '@/plugin-api';

/**
 * Templates as plain data (`Template.data`) and the pure work around them: snapshot a project or a task, put a project
 * template back into a workspace with new ids and shifted dates, and plan the commands of a task template.
 * Dates are kept as whole days from a base: the project start (or today) for projects, today for tasks.
 */

export interface TemplateTask {
  /** The id it had: links dependencies inside the template. */
  key: Id;
  name: string;
  notes: string;
  type: TaskType;
  startOffset?: number;
  dueOffset?: number;
  values: Record<Id, FieldValue>;
  tagIds: Id[];
  dependencyKeys: Id[];
  estimateMinutes?: number;
  subtasks: TemplateTask[];
}

export interface ProjectTemplateData {
  base: 'start' | 'today';
  project: {
    color: Color;
    icon: string;
    description: string;
    privacy: Privacy;
    views: ProjectViewKind[];
    customFieldIds: Id[];
    dueOffset?: number;
  };
  sections: { name: string; marksComplete?: boolean; wipLimit?: number; tasks: TemplateTask[] }[];
}

export interface TaskTemplateData {
  notes: string;
  assigneeId?: Id;
  dueOffset?: number;
  values: Record<Id, FieldValue>;
  tagIds: Id[];
  subtasks: { name: string; notes?: string; assigneeId?: Id; dueOffset?: number }[];
}

const offset = (base: string, date?: string) => (date ? dates.daysBetween(base, date) : undefined);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A project as a template: sections, tasks with subtasks, fields, tags, dependencies inside it, relative dates. */
export function snapshotProject(
  ws: Workspace,
  projectId: Id,
  base: 'start' | 'today' = 'start',
  today = dates.today(),
): ProjectTemplateData {
  const project = ws.projects[projectId];
  if (!project) {
    throw new Error(`project ${projectId} not found`);
  }
  const from = base === 'start' ? (project.startOn ?? today) : today;
  const sections = project.sectionIds.map((id) => ws.sections[id]).filter((s) => !!s);
  const inside = new Set<Id>();
  const collect = (id: Id) => {
    const t = ws.tasks[id];
    if (t && !inside.has(id)) {
      inside.add(id);
      t.subtaskIds.forEach(collect);
    }
  };
  sections.forEach((s) => s!.taskIds.forEach(collect));
  const snap = (t: Task): TemplateTask => ({
    key: t.id,
    name: t.name,
    notes: t.notes,
    type: t.type,
    startOffset: offset(from, t.startOn),
    dueOffset: offset(from, t.dueOn),
    values: clone(t.values),
    tagIds: [...t.tagIds],
    dependencyKeys: t.dependencyIds.filter((d) => inside.has(d)),
    estimateMinutes: t.estimateMinutes,
    subtasks: t.subtaskIds
      .map((id) => ws.tasks[id])
      .filter((x): x is Task => !!x)
      .map(snap),
  });
  return {
    base,
    project: {
      color: project.color,
      icon: project.icon,
      description: project.description,
      privacy: project.privacy,
      views: [...project.views],
      customFieldIds: [...project.customFieldIds],
      dueOffset: offset(from, project.dueOn),
    },
    sections: sections.map((s) => ({
      name: s!.name,
      marksComplete: s!.marksComplete,
      wipLimit: s!.wipLimit,
      tasks: s!.taskIds
        .map((id) => ws.tasks[id])
        .filter((x): x is Task => !!x)
        .map(snap),
    })),
  };
}

/**
 * Inserts a project from a template into `ws` (mutated): new ids everywhere, dates shifted to `startOn`, fields and
 * tags that no longer exist dropped. Returns the new project's id.
 */
export function applyProjectTemplate(
  ws: Workspace,
  data: ProjectTemplateData,
  options: { name: string; startOn: string; now?: string; id?: () => Id },
): Id {
  const id = options.id ?? newId;
  const now = options.now ?? new Date().toISOString();
  const at = (days?: number) => (days == null ? undefined : dates.addDays(options.startOn, days));
  const project: Project = {
    id: id(),
    kind: 'project',
    name: options.name,
    color: data.project.color,
    icon: data.project.icon,
    ownerId: ws.meId,
    memberIds: [ws.meId],
    privacy: data.project.privacy,
    description: data.project.description,
    sectionIds: [],
    customFieldIds: data.project.customFieldIds.filter((f) => ws.customFields[f]),
    views: [...data.project.views],
    viewConfigs: {},
    startOn: options.startOn,
    dueOn: at(data.project.dueOffset),
    archived: false,
    resources: [],
    baselines: [],
    createdAt: now,
  };
  ws.projects[project.id] = project;

  // new ids first, so dependencies can point forward
  const ids = new Map<Id, Id>();
  const assign = (t: TemplateTask) => {
    ids.set(t.key, id());
    t.subtasks.forEach(assign);
  };
  data.sections.forEach((s) => s.tasks.forEach(assign));

  const insert = (t: TemplateTask, parentId: Id | undefined, sectionId: Id): Id => {
    const task: Task = {
      id: ids.get(t.key)!,
      name: t.name,
      notes: t.notes,
      type: t.type,
      approvalStatus: t.type === 'approval' ? 'pending' : undefined,
      startOn: at(t.startOffset),
      dueOn: at(t.dueOffset),
      completed: false,
      parentId,
      subtaskIds: [],
      memberships: parentId ? [] : [{ projectId: project.id, sectionId }],
      tagIds: t.tagIds.filter((x) => ws.tags[x]),
      followerIds: [ws.meId],
      dependencyIds: t.dependencyKeys.map((k) => ids.get(k)).filter((x): x is Id => !!x),
      values: Object.fromEntries(Object.entries(clone(t.values)).filter(([f]) => ws.customFields[f])),
      likes: [],
      estimateMinutes: t.estimateMinutes,
      createdAt: now,
      createdById: ws.meId,
      modifiedAt: now,
    };
    ws.tasks[task.id] = task;
    task.subtaskIds = t.subtasks.map((s) => insert(s, task.id, sectionId));
    return task.id;
  };
  for (const s of data.sections) {
    const section = {
      id: id(),
      projectId: project.id,
      name: s.name,
      taskIds: [] as Id[],
      marksComplete: s.marksComplete,
      wipLimit: s.wipLimit,
    };
    ws.sections[section.id] = section;
    project.sectionIds.push(section.id);
    section.taskIds = s.tasks.map((t) => insert(t, undefined, section.id));
  }
  return project.id;
}

/** Number of tasks (with subtasks) in a project template. */
export const countTasks = (data: ProjectTemplateData): number => {
  const count = (list: TemplateTask[]): number => list.reduce((n, t) => n + 1 + count(t.subtasks), 0);
  return data.sections.reduce((n, s) => n + count(s.tasks), 0);
};

/** A task as a task template: description, assignee, due date (days from today), fields, tags, its subtasks. */
export function snapshotTask(ws: Workspace, taskId: Id, today = dates.today()): TaskTemplateData {
  const task = ws.tasks[taskId];
  if (!task) {
    throw new Error(`task ${taskId} not found`);
  }
  return {
    notes: task.notes,
    assigneeId: task.assigneeId,
    dueOffset: offset(today, task.dueOn),
    values: clone(task.values),
    tagIds: [...task.tagIds],
    subtasks: task.subtaskIds
      .map((id) => ws.tasks[id])
      .filter((x): x is Task => !!x)
      .map((s) => ({ name: s.name, notes: s.notes || undefined, assigneeId: s.assigneeId, dueOffset: offset(today, s.dueOn) })),
  };
}

/** The core commands that apply a task template to the task `target`: what it lacks is added, fields and subtasks too. */
export function taskTemplateSteps(
  ws: Workspace,
  data: TaskTemplateData,
  target: Pick<Task, 'id' | 'notes' | 'assigneeId'>,
  today = dates.today(),
): { command: string; params: Record<string, unknown> }[] {
  const update: Record<string, unknown> = {};
  if (data.notes) {
    update.notes = target.notes ? `${target.notes}\n\n${data.notes}` : data.notes;
  }
  if (data.assigneeId && !target.assigneeId && ws.users[data.assigneeId]) {
    update.assigneeId = data.assigneeId;
  }
  if (data.dueOffset != null) {
    update.dueOn = dates.addDays(today, data.dueOffset);
  }
  return [
    ...(Object.keys(update).length ? [{ command: 'task.update', params: { id: target.id, ...update } }] : []),
    ...Object.entries(data.values)
      .filter(([fieldId]) => ws.customFields[fieldId])
      .map(([fieldId, value]) => ({ command: 'task.setField', params: { id: target.id, fieldId, value } })),
    ...data.tagIds.filter((tagId) => ws.tags[tagId]).map((tagId) => ({ command: 'task.addTag', params: { id: target.id, tagId } })),
    ...data.subtasks.map((s) => ({
      command: 'task.create',
      params: {
        name: s.name,
        parentId: target.id,
        notes: s.notes,
        assigneeId: s.assigneeId && ws.users[s.assigneeId] ? s.assigneeId : undefined,
        dueOn: s.dueOffset == null ? undefined : dates.addDays(today, s.dueOffset),
      },
    })),
  ];
}
