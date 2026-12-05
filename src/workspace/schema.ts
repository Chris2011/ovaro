import { AppError, fail, ok, type Result } from '@/shared/errors';
import type { Color, CustomField, Id, Project, Section, Task, User, Workspace } from './types';

export const CURRENT_SCHEMA = 1;

/** Short, URL-friendly, unique enough for one device: time + 48 random bits, base 36. */
export function newId(): Id {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `${Date.now().toString(36)}${random[0]!.toString(36)}${(random[1]! & 0xffff).toString(36)}`;
}

export const COLORS: Color[] = [
  'red',
  'orange',
  'yellow-orange',
  'yellow',
  'yellow-green',
  'green',
  'blue-green',
  'aqua',
  'blue',
  'indigo',
  'purple',
  'magenta',
  'hot-pink',
  'pink',
  'cool-gray',
];

export const colorAt = (i: number): Color => COLORS[((i % COLORS.length) + COLORS.length) % COLORS.length]!;

const now = () => new Date().toISOString();

export function createUser(name: string, email: string, index = 0, role: User['role'] = 'member'): User {
  return { id: newId(), name, email, color: colorAt(index * 3 + 2), capacity: 40, role };
}

/** The sections every My tasks list starts with (i18n keys; renamed sections keep their own text). */
export const MY_TASKS_SECTIONS = ['myTasks.recentlyAssigned', 'myTasks.doToday', 'myTasks.doNextWeek', 'myTasks.doLater'] as const;

export function createSection(projectId: Id, name: string): Section {
  return { id: newId(), projectId, name, taskIds: [] };
}

export function createProjectEntity(name: string, ownerId: Id, init: Partial<Project> = {}): Project {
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
    ...init,
  };
}

export function createTaskEntity(name: string, createdById: Id, init: Partial<Task> = {}): Task {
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
    followerIds: [createdById],
    dependencyIds: [],
    values: {},
    likes: [],
    createdAt: stamp,
    createdById,
    modifiedAt: stamp,
    ...init,
  };
}

export function createField(name: string, type: CustomField['type'], init: Partial<CustomField> = {}): CustomField {
  return { id: newId(), name, description: '', type, options: [], precision: 0, scope: 'library', ...init };
}

/** Adds a user's My tasks list (a private project with the four default sections) to `ws`. */
export function addMyTasks(ws: Workspace, userId: Id): Project {
  const project = createProjectEntity('myTasks.title', userId, {
    kind: 'my-tasks',
    privacy: 'private',
    views: ['list', 'board', 'calendar', 'files'],
  });
  ws.projects[project.id] = project;
  for (const name of MY_TASKS_SECTIONS) {
    const section = createSection(project.id, name);
    ws.sections[section.id] = section;
    project.sectionIds.push(section.id);
  }
  return project;
}

/** An empty workspace with one person (the one using Ovaro) and their My tasks. */
export function createWorkspace(name = 'My workspace', me: { name: string; email: string } = { name: 'Me', email: '' }): Workspace {
  const stamp = now();
  const user = createUser(me.name, me.email, 0, 'admin');
  const ws: Workspace = {
    schema: 1,
    id: newId(),
    name,
    meId: user.id,
    users: { [user.id]: user },
    teams: {},
    projects: {},
    sections: {},
    tasks: {},
    customFields: {},
    tags: {},
    stories: {},
    statusUpdates: {},
    goals: {},
    portfolios: {},
    messages: {},
    rules: {},
    forms: {},
    templates: {},
    pages: {},
    notifications: {},
    attachments: {},
    timeEntries: {},
    tables: {},
    dashboards: {},
    favorites: [],
    recent: [],
    meta: { createdAt: stamp, updatedAt: stamp },
  };
  addMyTasks(ws, user.id);
  return ws;
}

/** Upgrades older schema versions step by step. Index i migrates version i to i + 1. */
const MIGRATIONS: ((raw: Record<string, unknown>) => Record<string, unknown>)[] = [];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const RECORDS = [
  'users',
  'teams',
  'projects',
  'sections',
  'tasks',
  'customFields',
  'tags',
  'stories',
  'statusUpdates',
  'goals',
  'portfolios',
  'messages',
  'rules',
  'forms',
  'templates',
  'pages',
  'notifications',
  'attachments',
  'timeEntries',
  'tables',
  'dashboards',
] as const;

/** Validates and migrates stored or imported workspace JSON. Never throws. */
export function migrateWorkspace(raw: unknown): Result<Workspace> {
  if (!isRecord(raw)) {
    return fail(new AppError('workspace.invalid', 'Workspace data is not an object'));
  }
  let data = raw;
  let version = typeof data.schema === 'number' ? data.schema : 0;
  if (version > CURRENT_SCHEMA) {
    return fail(new AppError('workspace.tooNew', 'Workspace was saved by a newer version', { version }));
  }
  while (version < CURRENT_SCHEMA) {
    const step = MIGRATIONS[version];
    if (!step) {
      return fail(new AppError('workspace.invalid', 'No migration for schema version', { version }));
    }
    data = { ...step(data), schema: version + 1 };
    version++;
  }
  if (typeof data.id !== 'string' || typeof data.name !== 'string' || typeof data.meId !== 'string' || !isRecord(data.users)) {
    return fail(new AppError('workspace.invalid', 'Workspace is missing id, name, meId or users'));
  }
  const ws = { ...data } as Record<string, unknown>;
  for (const key of RECORDS) {
    if (!isRecord(ws[key])) {
      ws[key] = {};
    }
  }
  ws.favorites = Array.isArray(ws.favorites) ? ws.favorites : [];
  ws.recent = Array.isArray(ws.recent) ? ws.recent : [];
  ws.meta = isRecord(ws.meta) ? ws.meta : { createdAt: now(), updatedAt: now() };
  return ok(ws as unknown as Workspace);
}
