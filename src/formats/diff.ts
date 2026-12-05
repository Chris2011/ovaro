import { addMyTasks, migrateWorkspace } from '@/workspace/schema';
import { placeInMyTasks } from '@/workspace/taskCommands';
import type { Id, Project, Section, Task, Workspace } from '@/workspace/types';

/**
 * Import with a comparison: a file (whole workspace or one project, Ovaro format) is compared with the open workspace
 * by id before anything changes. Each task is new (only in the file), changed (which fields; completed or reopened),
 * only here (in the open workspace but not in the file – deleted there or added here) or the same. The user picks
 * what to take over; `applyImport` does exactly that, as one undo step.
 */

export type DiffKind = 'new' | 'changed' | 'onlyHere' | 'same';

/** A field that differs, from the open workspace's point of view. */
export type TaskField =
  | 'name'
  | 'notes'
  | 'completed'
  | 'dueOn'
  | 'startOn'
  | 'assignee'
  | 'section'
  | 'parent'
  | 'tags'
  | 'fields'
  | 'type';

export interface TaskDiff {
  id: Id;
  name: string;
  kind: DiffKind;
  fields: TaskField[];
  /** In the file the task is completed and here not (`checked`), or the other way round (`unchecked`). */
  completion?: 'checked' | 'unchecked';
  /** Completed (in the file for new/changed, here for onlyHere/same). */
  completed: boolean;
  depth: number;
}

export interface ProjectDiff {
  id: Id;
  name: string;
  kind: DiffKind;
  /** Project name, colour or sections differ. */
  changed: string[];
  tasks: TaskDiff[];
  counts: Record<DiffKind, number>;
}

export interface WorkspaceDiff {
  projects: ProjectDiff[];
  /** People, fields and tags in the file that are not here (they come along when needed). */
  extras: { users: number; fields: number; tags: number };
}

/** An import file in Ovaro format: a whole workspace or one project (`format: 'ovaro-project'`). */
export interface OvaroProjectFile {
  format: 'ovaro-project';
  version: 1;
  exportedAt: string;
  projectId: Id;
  data: Partial<Workspace>;
}

/** Reads an Ovaro file: always a full workspace document (a project file is completed with empty records). */
export function readOvaroFile(json: unknown): { incoming: Workspace; projectIds?: Id[] } {
  const raw = json as Partial<OvaroProjectFile> & Partial<Workspace>;
  if (raw?.format === 'ovaro-project' && raw.data && raw.projectId) {
    const ws = migrateWorkspace({ schema: 1, id: 'file', name: 'file', meId: '', users: {}, ...raw.data });
    if (!ws.ok) {
      throw ws.error;
    }
    return { incoming: ws.value, projectIds: [raw.projectId] };
  }
  const ws = migrateWorkspace(json);
  if (!ws.ok) {
    throw ws.error;
  }
  return { incoming: ws.value };
}

/** A project of the open workspace as an Ovaro project file: its tasks and everything they refer to. */
export function exportProject(ws: Workspace, projectId: Id, now = new Date().toISOString()): OvaroProjectFile {
  const project = ws.projects[projectId]!;
  const tasks = projectTasks(ws, project);
  const ids = new Set(tasks.map((t) => t.id));
  const pick = <T extends { id: Id }>(record: Record<Id, T>, keep: (x: T) => boolean) =>
    Object.fromEntries(
      Object.values(record)
        .filter(keep)
        .map((x) => [x.id, x]),
    );
  const userIds = new Set([
    project.ownerId,
    ...project.memberIds,
    ...tasks.flatMap((t) => [t.assigneeId, t.createdById, ...t.followerIds].filter((x): x is Id => !!x)),
  ]);
  const stories = pick(
    ws.stories,
    (s) => (s.target.type === 'task' && ids.has(s.target.id)) || (s.target.type === 'project' && s.target.id === projectId),
  );
  Object.values(stories).forEach((s) => userIds.add(s.authorId));
  const data: Partial<Workspace> = {
    projects: { [projectId]: project },
    sections: pick(ws.sections, (s) => s.projectId === projectId),
    tasks: Object.fromEntries(tasks.map((t) => [t.id, t])),
    stories,
    users: pick(ws.users, (u) => userIds.has(u.id)),
    customFields: pick(ws.customFields, (f) => project.customFieldIds.includes(f.id) || tasks.some((t) => f.id in t.values)),
    tags: pick(ws.tags, (tag) => tasks.some((t) => t.tagIds.includes(tag.id))),
    attachments: pick(ws.attachments, (a) => a.target.type === 'task' && ids.has(a.target.id)),
    statusUpdates: pick(ws.statusUpdates, (s) => s.target.type === 'project' && s.target.id === projectId),
  };
  return { format: 'ovaro-project', version: 1, exportedAt: now, projectId, data: JSON.parse(JSON.stringify(data)) as Partial<Workspace> };
}

/** Top-level tasks of a project and all their subtasks, depth first. */
function projectTasks(ws: Workspace, project: Project): Task[] {
  const out: Task[] = [];
  const walk = (t: Task | undefined) => {
    if (t && !out.includes(t)) {
      out.push(t);
      t.subtaskIds.forEach((id) => walk(ws.tasks[id]));
    }
  };
  for (const sid of project.sectionIds) {
    ws.sections[sid]?.taskIds.forEach((id) => walk(ws.tasks[id]));
  }
  return out;
}

const depthOf = (ws: Workspace, task: Task): number => {
  let d = 0;
  let p = task.parentId ? ws.tasks[task.parentId] : undefined;
  while (p && d < 20) {
    d++;
    p = p.parentId ? ws.tasks[p.parentId] : undefined;
  }
  return d;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function taskFields(here: Task, file: Task, projectId: Id): TaskField[] {
  const section = (t: Task) => t.memberships.find((m) => m.projectId === projectId)?.sectionId;
  const out: TaskField[] = [];
  const check = (field: TaskField, a: unknown, b: unknown) => !same(a, b) && out.push(field);
  check('name', here.name, file.name);
  check('notes', here.notes, file.notes);
  check('completed', here.completed, file.completed);
  check('dueOn', here.dueOn, file.dueOn);
  check('startOn', here.startOn, file.startOn);
  check('assignee', here.assigneeId, file.assigneeId);
  check('section', section(here), section(file));
  check('parent', here.parentId, file.parentId);
  check('tags', [...here.tagIds].sort(), [...file.tagIds].sort());
  check('fields', here.values, file.values);
  check('type', here.type, file.type);
  return out;
}

/** Compares the file with the open workspace – all projects of the file, or only `projectIds`. */
export function diffWorkspaces(current: Workspace, incoming: Workspace, projectIds?: Id[]): WorkspaceDiff {
  const ids =
    projectIds ??
    Object.values(incoming.projects)
      .filter((p) => p.kind === 'project')
      .map((p) => p.id);
  const projects: ProjectDiff[] = [];
  for (const pid of ids) {
    const fileProject = incoming.projects[pid];
    const hereProject = current.projects[pid];
    if (!fileProject) {
      continue;
    }
    const fileTasks = projectTasks(incoming, fileProject);
    const hereTasks = hereProject ? projectTasks(current, hereProject) : [];
    const fileIds = new Set(fileTasks.map((t) => t.id));
    const tasks: TaskDiff[] = [];
    for (const ft of fileTasks) {
      const ht = current.tasks[ft.id];
      const fields = ht ? taskFields(ht, ft, pid) : [];
      tasks.push({
        id: ft.id,
        name: ft.name,
        kind: !ht ? 'new' : fields.length ? 'changed' : 'same',
        fields,
        completion: ht && ht.completed !== ft.completed ? (ft.completed ? 'checked' : 'unchecked') : undefined,
        completed: ft.completed,
        depth: depthOf(incoming, ft),
      });
    }
    for (const ht of hereTasks.filter((t) => !fileIds.has(t.id))) {
      tasks.push({ id: ht.id, name: ht.name, kind: 'onlyHere', fields: [], completed: ht.completed, depth: depthOf(current, ht) });
    }
    const changed: string[] = [];
    if (hereProject) {
      if (hereProject.name !== fileProject.name) {
        changed.push('name');
      }
      if (hereProject.color !== fileProject.color) {
        changed.push('color');
      }
      const sectionNames = (ws: Workspace, p: Project) => p.sectionIds.map((id) => ws.sections[id]?.name);
      if (!same(sectionNames(current, hereProject), sectionNames(incoming, fileProject))) {
        changed.push('sections');
      }
    }
    const counts: Record<DiffKind, number> = { new: 0, changed: 0, onlyHere: 0, same: 0 };
    tasks.forEach((t) => counts[t.kind]++);
    projects.push({
      id: pid,
      name: fileProject.name,
      kind: !hereProject ? 'new' : changed.length || counts.new || counts.changed || counts.onlyHere ? 'changed' : 'same',
      changed,
      tasks,
      counts,
    });
  }
  const missing = (key: 'users' | 'customFields' | 'tags') => Object.keys(incoming[key]).filter((id) => !(id in current[key])).length;
  return { projects, extras: { users: missing('users'), fields: missing('customFields'), tags: missing('tags') } };
}

export interface ImportSelection {
  /** Tasks (new or changed) to take from the file; their projects and sections come along. */
  take: Id[];
  /** Tasks only here to delete (with their subtasks). */
  remove: Id[];
  /** Projects whose name, colour and section names to take from the file. */
  projects: Id[];
}

/** Applies the chosen parts of the file to the workspace (mutates `ws`). Returns how many tasks were taken and removed. */
export function applyImport(ws: Workspace, incoming: Workspace, sel: ImportSelection): { taken: number; removed: number } {
  const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
  const ensure = (key: 'users' | 'customFields' | 'tags', id: Id | undefined) => {
    if (id && !(id in ws[key]) && id in incoming[key]) {
      (ws[key] as Record<Id, unknown>)[id] = clone(incoming[key][id]);
      if (key === 'users' && !Object.values(ws.projects).some((p) => p.kind === 'my-tasks' && p.ownerId === id)) {
        const myTasks = Object.values(incoming.projects).find((p) => p.kind === 'my-tasks' && p.ownerId === id);
        if (myTasks) {
          ws.projects[myTasks.id] = { ...clone(myTasks), sectionIds: [...myTasks.sectionIds] };
          myTasks.sectionIds.forEach((s) => (ws.sections[s] = { ...clone(incoming.sections[s]!), taskIds: [] }));
        } else {
          addMyTasks(ws, id);
        }
      }
    }
  };
  const ensureProject = (pid: Id): Project | undefined => {
    if (!ws.projects[pid] && incoming.projects[pid]) {
      const p = clone(incoming.projects[pid]!);
      ws.projects[pid] = { ...p, sectionIds: [] };
      [p.ownerId, ...p.memberIds].forEach((u) => ensure('users', u));
      p.customFieldIds.forEach((f) => ensure('customFields', f));
    }
    return ws.projects[pid];
  };
  const ensureSection = (sid: Id): Section | undefined => {
    if (!ws.sections[sid] && incoming.sections[sid]) {
      const s = incoming.sections[sid]!;
      const project = ensureProject(s.projectId);
      if (!project) {
        return undefined;
      }
      ws.sections[sid] = { ...clone(s), taskIds: [] };
      const at = incoming.projects[s.projectId]?.sectionIds.indexOf(sid) ?? -1;
      project.sectionIds.splice(at < 0 ? project.sectionIds.length : Math.min(at, project.sectionIds.length), 0, sid);
    }
    return ws.sections[sid];
  };

  for (const pid of sel.projects) {
    const here = ensureProject(pid);
    const file = incoming.projects[pid];
    if (here && file) {
      here.name = file.name;
      here.color = file.color;
      file.sectionIds.forEach((sid) => {
        const s = ensureSection(sid);
        if (s && incoming.sections[sid]) {
          s.name = incoming.sections[sid]!.name;
        }
      });
    }
  }

  // tasks: parents first, so subtasks find their parent
  const take = new Set(sel.take);
  const order = sel.take
    .map((id) => incoming.tasks[id])
    .filter((t): t is Task => !!t)
    .sort((a, b) => depthOf(incoming, a) - depthOf(incoming, b));
  for (const ft of order) {
    const previous = ws.tasks[ft.id];
    const task: Task = { ...clone(ft), subtaskIds: previous ? previous.subtaskIds.filter((id) => ws.tasks[id]) : [] };
    [task.assigneeId, task.createdById, ...task.followerIds].forEach((u) => ensure('users', u));
    Object.keys(task.values).forEach((f) => ensure('customFields', f));
    task.tagIds.forEach((tag) => ensure('tags', tag));
    // out of its old places
    for (const s of Object.values(ws.sections)) {
      if (!ws.projects[s.projectId] || ws.projects[s.projectId]!.kind === 'project') {
        s.taskIds = s.taskIds.filter((id) => id !== ft.id);
      }
    }
    if (previous?.parentId && ws.tasks[previous.parentId]) {
      ws.tasks[previous.parentId]!.subtaskIds = ws.tasks[previous.parentId]!.subtaskIds.filter((id) => id !== ft.id);
    }
    // into the file's places
    task.memberships = task.memberships.filter((m) => ensureSection(m.sectionId));
    ws.tasks[ft.id] = task;
    if (task.parentId) {
      const parent = ws.tasks[task.parentId];
      if (parent) {
        const fileOrder = incoming.tasks[task.parentId]?.subtaskIds ?? [];
        parent.subtaskIds = insertInOrder(parent.subtaskIds, task.id, fileOrder);
      } else {
        task.parentId = undefined;
      }
    }
    for (const m of task.memberships) {
      const s = ws.sections[m.sectionId]!;
      s.taskIds = insertInOrder(s.taskIds, task.id, incoming.sections[m.sectionId]?.taskIds ?? []);
    }
    if (previous?.assigneeId !== task.assigneeId) {
      placeInMyTasks(ws, task, previous?.assigneeId);
    } else if (!previous) {
      placeInMyTasks(ws, task);
    }
  }
  // comments, attachments and status updates of what was taken
  for (const s of Object.values(incoming.stories)) {
    if (s.target.type === 'task' && take.has(s.target.id) && !ws.stories[s.id]) {
      ensure('users', s.authorId);
      ws.stories[s.id] = clone(s);
    }
  }
  for (const a of Object.values(incoming.attachments)) {
    if (a.target.type === 'task' && take.has(a.target.id) && !ws.attachments[a.id]) {
      ws.attachments[a.id] = clone(a);
    }
  }

  // tasks only here, deleted in the file
  let removed = 0;
  const drop = (id: Id) => {
    const t = ws.tasks[id];
    if (!t) {
      return;
    }
    t.subtaskIds.forEach(drop);
    for (const s of Object.values(ws.sections)) {
      s.taskIds = s.taskIds.filter((x) => x !== id);
    }
    if (t.parentId && ws.tasks[t.parentId]) {
      ws.tasks[t.parentId]!.subtaskIds = ws.tasks[t.parentId]!.subtaskIds.filter((x) => x !== id);
    }
    for (const other of Object.values(ws.tasks)) {
      other.dependencyIds = other.dependencyIds.filter((x) => x !== id);
    }
    delete ws.tasks[id];
    removed++;
  };
  sel.remove.forEach(drop);
  return { taken: order.length, removed };
}

/** Puts `id` into `list` at the place the file's order gives it (after its predecessor there), else at the end. */
function insertInOrder(list: Id[], id: Id, fileOrder: Id[]): Id[] {
  const out = list.filter((x) => x !== id);
  const at = fileOrder.indexOf(id);
  for (let i = at - 1; i >= 0; i--) {
    const before = out.indexOf(fileOrder[i]!);
    if (before >= 0) {
      out.splice(before + 1, 0, id);
      return out;
    }
  }
  const after = fileOrder
    .slice(at + 1)
    .map((x) => out.indexOf(x))
    .find((i) => i >= 0);
  out.splice(after ?? out.length, 0, id);
  return out;
}
