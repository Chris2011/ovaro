import {
  COLORS,
  newId,
  queries,
  type CustomField,
  type FieldValue,
  type Id,
  type Project,
  type Section,
  type Tag,
  type Task,
  type User,
  type Workspace,
} from '@/plugin-api';

/** What an import adds to the workspace (structurally the core's `WorkspaceFragment`). */
export type Fragment = Partial<Pick<Workspace, 'projects' | 'sections' | 'tasks' | 'customFields' | 'tags' | 'users'>>;

/** One task in the shape of the common work-management REST API. */
export interface ApiTask {
  gid: string;
  name: string;
  notes?: string;
  completed?: boolean;
  completed_at?: string | null;
  assignee?: { name?: string; email?: string } | null;
  start_on?: string | null;
  due_on?: string | null;
  memberships?: { project?: { name?: string }; section?: { name?: string } }[];
  tags?: { name: string }[];
  parent?: { gid: string; name?: string } | null;
  custom_fields?: { name: string; display_value?: string | null }[];
}

/** A project's tasks (subtasks after their parent) in the API shape `{ data: [...] }`. */
export function projectToApiJson(ws: Workspace, projectId: Id): { data: ApiTask[] } {
  const project = ws.projects[projectId];
  if (!project) {
    return { data: [] };
  }
  const fields = project.customFieldIds.map((id) => ws.customFields[id]).filter((x): x is CustomField => !!x);
  const data = queries.projectTasksDeep(ws, projectId).map((t): ApiTask => {
    const a = t.assigneeId ? ws.users[t.assigneeId] : undefined;
    const section = t.parentId ? undefined : queries.sectionOf(ws, t.id, projectId);
    const parent = t.parentId ? ws.tasks[t.parentId] : undefined;
    return {
      gid: t.id,
      name: t.name,
      notes: t.notes,
      completed: t.completed,
      completed_at: t.completedAt ?? null,
      assignee: a ? { name: a.name, email: a.email } : null,
      start_on: t.startOn ?? null,
      due_on: t.dueOn ?? null,
      memberships: section ? [{ project: { name: project.name }, section: { name: section.name } }] : [],
      tags: t.tagIds
        .map((id) => ws.tags[id])
        .filter((x): x is Tag => !!x)
        .map((x) => ({ name: x.name })),
      parent: parent ? { gid: parent.id, name: parent.name } : null,
      custom_fields: fields.map((fl) => ({ name: fl.name, display_value: queries.fieldText(ws, fl, t.values[fl.id]) || null })),
    };
  });
  return { data };
}

const now = () => new Date().toISOString();

function newTask(name: string, by: Id): Task {
  const stamp = now();
  return {
    id: newId(),
    name,
    notes: '',
    type: 'task',
    completed: false,
    subtaskIds: [],
    memberships: [],
    tagIds: [],
    followerIds: [by],
    dependencyIds: [],
    values: {},
    likes: [],
    createdAt: stamp,
    createdById: by,
    modifiedAt: stamp,
  };
}

function newProject(name: string, ownerId: Id): Project {
  return {
    id: newId(),
    kind: 'project',
    name,
    color: 'blue',
    icon: 'list',
    ownerId,
    memberIds: [ownerId],
    privacy: 'public',
    description: '',
    sectionIds: [],
    customFieldIds: [],
    views: ['overview', 'list', 'board', 'timeline', 'gantt', 'calendar', 'workflow', 'dashboard', 'messages', 'files', 'note'],
    viewConfigs: {},
    archived: false,
    resources: [],
    baselines: [],
    createdAt: now(),
  };
}

/** API-shaped tasks as a new project: sections from memberships, people by email or name, tags, subtasks, text/number fields. */
export function apiJsonToFragment(tasks: readonly ApiTask[], ws: Workspace, fallbackName: string): { fragment: Fragment; projectId: Id } {
  const me = ws.meId;
  const f = { projects: {}, sections: {}, tasks: {}, customFields: {}, tags: {}, users: {} } as Required<Fragment>;
  const project = newProject(tasks.flatMap((t) => t.memberships ?? []).find((m) => m.project?.name)?.project?.name ?? fallbackName, me);
  f.projects[project.id] = project;

  const sections = new Map<string, Section>();
  const sectionFor = (name = '') => {
    let s = sections.get(name);
    if (!s) {
      s = { id: newId(), projectId: project.id, name: name || 'sections.untitled', taskIds: [] };
      sections.set(name, s);
      f.sections[s.id] = s;
      project.sectionIds.push(s.id);
    }
    return s;
  };
  const users = Object.values(ws.users);
  const person = (a: { name?: string; email?: string }): User => {
    const email = a.email?.toLowerCase();
    let user = users.find((u) => (email ? u.email.toLowerCase() === email : u.name.toLowerCase() === (a.name ?? '').toLowerCase()));
    if (!user) {
      user = {
        id: newId(),
        name: a.name || email?.split('@')[0] || '?',
        email: email ?? '',
        color: COLORS[(users.length * 3 + 2) % COLORS.length]!,
        capacity: 40,
        role: 'member',
      };
      users.push(user);
      f.users[user.id] = user;
    }
    return user;
  };
  const tags = Object.values(ws.tags);
  const tagFor = (name: string): Id => {
    let tag = tags.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!tag) {
      tag = { id: newId(), name, color: COLORS[tags.length % COLORS.length]! };
      tags.push(tag);
      f.tags[tag.id] = tag;
    }
    return tag.id;
  };
  // A field per custom field name: number when every value is numeric, else text.
  const fields = new Map<string, CustomField>();
  for (const cf of tasks.flatMap((t) => t.custom_fields ?? [])) {
    if (!fields.has(cf.name)) {
      const values = tasks
        .flatMap((t) => t.custom_fields ?? [])
        .filter((x) => x.name === cf.name && x.display_value)
        .map((x) => x.display_value!);
      const numeric = values.length > 0 && values.every((v) => /^-?\d+(?:\.\d+)?$/.test(v.trim()));
      const field: CustomField = {
        id: newId(),
        name: cf.name,
        description: '',
        type: numeric ? 'number' : 'text',
        options: [],
        precision: 0,
        scope: 'project',
      };
      fields.set(cf.name, field);
      f.customFields[field.id] = field;
      project.customFieldIds.push(field.id);
    }
  }

  const byGid = new Map<string, Task>();
  for (const t of tasks) {
    if (!t.name) {
      continue;
    }
    const task = newTask(t.name, me);
    task.notes = t.notes ?? '';
    task.completed = !!t.completed;
    if (t.completed) {
      task.completedById = me;
      if (t.completed_at) {
        task.completedAt = t.completed_at;
      }
    }
    if (t.assignee && (t.assignee.name || t.assignee.email)) {
      task.assigneeId = person(t.assignee).id;
    }
    if (t.start_on) {
      task.startOn = t.start_on.slice(0, 10);
    }
    if (t.due_on) {
      task.dueOn = t.due_on.slice(0, 10);
    }
    task.tagIds = [...new Set((t.tags ?? []).filter((x) => x.name).map((x) => tagFor(x.name)))];
    for (const cf of t.custom_fields ?? []) {
      const field = fields.get(cf.name)!;
      if (cf.display_value) {
        const value: FieldValue = field.type === 'number' ? Number(cf.display_value) : cf.display_value;
        task.values[field.id] = value;
      }
    }
    const parent = t.parent ? byGid.get(t.parent.gid) : undefined;
    if (parent) {
      task.parentId = parent.id;
      parent.subtaskIds.push(task.id);
    } else {
      const s = sectionFor(t.memberships?.[0]?.section?.name);
      task.memberships = [{ projectId: project.id, sectionId: s.id }];
      s.taskIds.push(task.id);
    }
    f.tasks[task.id] = task;
    byGid.set(t.gid, task);
  }
  if (!project.sectionIds.length) {
    sectionFor();
  }
  return { fragment: f, projectId: project.id };
}

const KEYS = ['projects', 'sections', 'tasks', 'customFields', 'tags', 'users'] as const;

/**
 * Ovaro's own project JSON (records `projects`, `sections`, `tasks` … like a template) with fresh ids, so it can be
 * imported any number of times; people with a known email become the existing person.
 */
export function ovaroJsonToFragment(data: Fragment, ws: Workspace): { fragment: Fragment; projectId?: Id } {
  const ids = new Map<string, string>();
  const known = Object.values(ws.users);
  for (const key of KEYS) {
    for (const [id, value] of Object.entries(data[key] ?? {})) {
      const email = key === 'users' ? (value as User).email?.toLowerCase() : undefined;
      ids.set(id, (email && known.find((u) => u.email.toLowerCase() === email)?.id) || newId());
    }
  }
  for (const field of Object.values(data.customFields ?? {})) {
    for (const o of field.options ?? []) {
      ids.set(o.id, newId());
    }
  }
  // shortcut: ids inside Markdown (mentions, task links) keep their old value; rewrite them when imports need it.
  const copy = JSON.parse(JSON.stringify(data), (_k, v: unknown) => (typeof v === 'string' && ids.has(v) ? ids.get(v) : v)) as Fragment;
  const fragment: Fragment = {};
  for (const key of KEYS) {
    const records = Object.values(copy[key] ?? {}) as { id: Id }[];
    (fragment as Record<string, Record<Id, unknown>>)[key] = Object.fromEntries(
      records.filter((r) => key !== 'users' || !ws.users[r.id]).map((r) => [r.id, r]),
    );
  }
  const projects = new Set(Object.keys(fragment.projects ?? {}));
  // People the file does not bring (and this workspace does not know) become "me" or nobody.
  const person = (id: Id | undefined) => !!id && (!!ws.users[id] || !!fragment.users?.[id]);
  for (const project of Object.values(fragment.projects ?? {})) {
    project.ownerId = person(project.ownerId) ? project.ownerId : ws.meId;
    project.memberIds = (project.memberIds ?? []).filter(person);
  }
  for (const task of Object.values(fragment.tasks ?? {})) {
    task.values = Object.fromEntries(Object.entries(task.values ?? {}).map(([k, v]) => [ids.get(k) ?? k, v]));
    task.memberships = (task.memberships ?? []).filter((m) => projects.has(m.projectId));
    task.createdById = person(task.createdById) ? task.createdById : ws.meId;
    task.followerIds = (task.followerIds ?? []).filter(person);
    if (!person(task.assigneeId)) {
      delete task.assigneeId;
    }
  }
  return { fragment, projectId: [...projects][0] };
}
