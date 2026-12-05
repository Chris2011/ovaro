import {
  COLORS,
  newId,
  queries,
  type Color,
  type CustomField,
  type FieldValue,
  type Id,
  type IsoDate,
  type Project,
  type Section,
  type Tag,
  type Task,
  type User,
  type Workspace,
} from '@/plugin-api';

/** What an import adds to the workspace (structurally the core's `WorkspaceFragment`). */
export type Fragment = Partial<Pick<Workspace, 'projects' | 'sections' | 'tasks' | 'customFields' | 'tags' | 'users'>>;

/** A date as `YYYY-MM-DD`: ISO (`2026-12-31`, also with a time), US `12/31/2026` or German `31.12.2026`. */
export function parseDate(value: string): IsoDate | undefined {
  const v = value.trim();
  let parts: [string, string, string] | undefined;
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(v))) {
    parts = [r[1]!, r[2]!, r[3]!];
  } else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/.exec(v))) {
    parts = [r[3]!, r[1]!, r[2]!];
  } else if ((r = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s.*)?$/.exec(v))) {
    parts = [r[3]!, r[2]!, r[1]!];
  }
  if (!parts) {
    return undefined;
  }
  const [y, m, d] = parts.map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return undefined;
  }
  return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
}

const TRUTHY = /^(true|yes|y|1|x|done|completed|complete|ja|erledigt|✓)$/i;

/** What a column becomes on import. */
export type Target =
  | 'ignore'
  | 'name'
  | 'description'
  | 'assignee'
  | 'start'
  | 'due'
  | 'section'
  | 'tags'
  | 'completed'
  | 'parent'
  | 'dependencies'
  | 'field';

export const TARGETS: Target[] = [
  'name',
  'description',
  'assignee',
  'start',
  'due',
  'section',
  'tags',
  'completed',
  'parent',
  'dependencies',
  'field',
  'ignore',
];

export interface ColumnMap {
  target: Target;
  /** For `field`: an existing custom field; none creates a new field named after the column. */
  fieldId?: Id;
}

const GUESSES: [RegExp, Target][] = [
  [/^(task id|id|gid|created at|created on|last modified|modified at|projects?|collaborators|followers|erstellt am)$/, 'ignore'],
  [/^(name|task|task name|title|aufgabe|aufgabenname|titel)$/, 'name'],
  [/^(notes|description|beschreibung|notizen)$/, 'description'],
  [/^(assignee|assignee email|assigned to|zuständig|zugewiesen an|verantwortlich)$/, 'assignee'],
  [/^(start|start date|start on|startdatum|beginn)$/, 'start'],
  [/^(due|due date|due on|deadline|fällig|fällig am|fälligkeitsdatum)$/, 'due'],
  [/^(section|column|section\/column|list|abschnitt|spalte)$/, 'section'],
  [/^(tags|labels|schlagwörter)$/, 'tags'],
  [/^(completed|completed at|done|erledigt|erledigt am)$/, 'completed'],
  [/^(parent|parent task|subtask of|übergeordnete aufgabe)$/, 'parent'],
  [/^(blocked by|blocked by \(dependencies\)|dependencies|abhängigkeiten|blockiert durch)$/, 'dependencies'],
];

/** Maps columns by their header (English and German names); other columns become custom fields (existing by name). */
export function guessMapping(header: readonly string[], ws: Workspace): ColumnMap[] {
  const fields = Object.values(ws.customFields);
  const mapping = header.map((h): ColumnMap => {
    const key = h.trim().toLowerCase();
    const target = GUESSES.find(([re]) => re.test(key))?.[1];
    if (target) {
      return { target };
    }
    if (!key) {
      return { target: 'ignore' };
    }
    const field = fields.find((f) => f.name.toLowerCase() === key && f.type !== 'formula' && f.type !== 'reference');
    return field ? { target: 'field', fieldId: field.id } : { target: 'field' };
  });
  if (mapping.length && !mapping.some((m) => m.target === 'name')) {
    mapping[0] = { target: 'name' };
  }
  return mapping;
}

/** Where rows go: an existing project, or a new one with this name. */
export interface ImportTarget {
  projectId?: Id;
  projectName: string;
}

const now = () => new Date().toISOString();
const colorAt = (i: number): Color => COLORS[i % COLORS.length]!;
const split = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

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

/** A new field for a column: number, date or a single-select when the values look like it, else text. */
function detectField(name: string, values: string[], index: number): CustomField {
  const filled = values.map((v) => v.trim()).filter(Boolean);
  const distinct = [...new Set(filled)];
  const numeric = filled.length > 0 && filled.every((v) => /^-?\d+(?:[.,]\d+)?$/.test(v));
  const dated = filled.length > 0 && filled.every((v) => parseDate(v));
  const choice = distinct.length > 0 && distinct.length <= 12 && distinct.length < filled.length;
  const type: CustomField['type'] = numeric ? 'number' : dated ? 'date' : choice ? 'enum' : 'text';
  const precision = numeric ? Math.max(0, ...filled.map((v) => v.split(/[.,]/)[1]?.length ?? 0)) : 0;
  const options = type === 'enum' ? distinct.map((o, i) => ({ id: newId(), name: o, color: colorAt(index + i), enabled: true })) : [];
  return { id: newId(), name, description: '', type, options, precision, scope: 'project' };
}

/**
 * Turns parsed rows into a fragment with new ids: a new project (or sections and tasks for an existing one), people
 * found by email or name (unknown ones are created), tags by name, subtasks by parent name (parents come first) and
 * "blocked by" names. Rows without a name are skipped.
 */
export function buildFragment(
  ws: Workspace,
  header: readonly string[],
  rows: readonly (readonly string[])[],
  mapping: readonly ColumnMap[],
  target: ImportTarget,
): { fragment: Fragment; projectId: Id } {
  const me = ws.meId;
  const f = { projects: {}, sections: {}, tasks: {}, customFields: {}, tags: {}, users: {} } as Required<Fragment>;
  const existing = target.projectId ? ws.projects[target.projectId] : undefined;
  const project = existing ?? newProject(target.projectName.trim() || 'Import', me);
  if (!existing) {
    f.projects[project.id] = project;
  }

  const sections = new Map<string, Section>();
  if (existing) {
    for (const s of queries.sectionsOf(ws, existing)) {
      sections.set(s.name.toLowerCase(), s);
    }
  }
  const sectionFor = (name: string): Section => {
    const key = name.trim().toLowerCase();
    const found = sections.get(key) ?? (key === '' && existing ? ws.sections[existing.sectionIds[0] ?? ''] : undefined);
    if (found) {
      return found;
    }
    const s: Section = { id: newId(), projectId: project.id, name: name.trim() || 'sections.untitled', taskIds: [] };
    sections.set(key, s);
    f.sections[s.id] = s;
    if (!existing) {
      project.sectionIds.push(s.id);
    }
    return s;
  };

  const users = [...Object.values(ws.users)];
  const person = (values: string[]): User => {
    const email = values.find((v) => v.includes('@'))?.toLowerCase();
    const name = values.find((v) => !v.includes('@'));
    const found = users.find(
      (u) => (email && u.email.toLowerCase() === email) || (!email && name && u.name.toLowerCase() === name.toLowerCase()),
    );
    if (found) {
      return found;
    }
    const user: User = {
      id: newId(),
      name: name ?? email!.split('@')[0]!,
      email: email ?? '',
      color: colorAt(users.length * 3 + 2),
      capacity: 40,
      role: 'member',
    };
    users.push(user);
    f.users[user.id] = user;
    return user;
  };

  const tags = [...Object.values(ws.tags)];
  const tagFor = (name: string): Tag => {
    let tag = tags.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!tag) {
      tag = { id: newId(), name, color: colorAt(tags.length) };
      tags.push(tag);
      f.tags[tag.id] = tag;
    }
    return tag;
  };

  // A field per mapped column: the chosen one, or a new one typed from the column's values.
  const fieldOf = mapping.map((m, i): CustomField | undefined => {
    if (m.target !== 'field') {
      return undefined;
    }
    if (m.fieldId && ws.customFields[m.fieldId]) {
      return ws.customFields[m.fieldId];
    }
    const field = detectField(
      header[i]?.trim() || `Field ${i + 1}`,
      rows.map((r) => r[i] ?? ''),
      i,
    );
    f.customFields[field.id] = field;
    return field;
  });
  const valueOf = (field: CustomField, raw: string): FieldValue => {
    switch (field.type) {
      case 'number':
      case 'currency':
      case 'percent': {
        const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
        return Number.isFinite(n) ? n : null;
      }
      case 'date':
        return parseDate(raw) ?? null;
      case 'checkbox':
        return TRUTHY.test(raw);
      case 'enum':
        return field.options.find((o) => o.name.toLowerCase() === raw.toLowerCase())?.id ?? null;
      case 'multi_enum':
        return split(raw).flatMap((n) => field.options.filter((o) => o.name.toLowerCase() === n.toLowerCase()).map((o) => o.id));
      case 'people':
        return split(raw).map((n) => person([n]).id);
      case 'formula':
      case 'reference':
        return null;
      default:
        return raw;
    }
  };

  const byName = new Map<string, Task>();
  const blockers: [Task, string[]][] = [];
  for (const row of rows) {
    const get = (t: Target) => mapping.flatMap((m, i) => (m.target === t && row[i]?.trim() ? [row[i]!.trim()] : []));
    const name = get('name')[0];
    if (!name) {
      continue;
    }
    const task = newTask(name, me);
    task.notes = get('description').join('\n\n');
    const assignee = get('assignee');
    if (assignee.length) {
      task.assigneeId = person(assignee).id;
    }
    const start = get('start').map(parseDate).find(Boolean);
    const due = get('due').map(parseDate).find(Boolean);
    if (start) {
      task.startOn = start;
    }
    if (due) {
      task.dueOn = due;
    }
    for (const v of get('completed')) {
      const at = parseDate(v);
      if (at || TRUTHY.test(v)) {
        task.completed = true;
        task.completedById = me;
        if (at) {
          task.completedAt = `${at}T00:00:00.000Z`;
        }
      }
    }
    task.tagIds = [
      ...new Set(
        get('tags')
          .flatMap(split)
          .map((n) => tagFor(n).id),
      ),
    ];
    mapping.forEach((_m, i) => {
      const field = fieldOf[i];
      const raw = row[i]?.trim();
      if (field && raw) {
        const value = valueOf(field, raw);
        if (value !== null && !(Array.isArray(value) && !value.length)) {
          task.values[field.id] = value;
        }
      }
    });
    const parent = byName.get((get('parent')[0] ?? '').toLowerCase());
    if (parent) {
      task.parentId = parent.id;
      parent.subtaskIds.push(task.id);
    } else {
      const s = sectionFor(get('section')[0] ?? '');
      task.memberships = [{ projectId: project.id, sectionId: s.id }];
      if (s.id in f.sections) {
        s.taskIds.push(task.id);
      }
    }
    const deps = get('dependencies').flatMap(split);
    if (deps.length) {
      blockers.push([task, deps]);
    }
    f.tasks[task.id] = task;
    byName.set(name.toLowerCase(), task);
  }
  for (const [task, names] of blockers) {
    task.dependencyIds = [...new Set(names.map((n) => byName.get(n.toLowerCase())?.id).filter((id): id is Id => !!id && id !== task.id))];
  }
  if (!existing) {
    if (!project.sectionIds.length) {
      sectionFor('');
    }
    project.customFieldIds = fieldOf.filter((x): x is CustomField => !!x).map((x) => x.id);
  }
  return { fragment: f, projectId: project.id };
}

/**
 * After merging a fragment into an existing project: lists its new sections in the project, its tasks in their
 * sections and every field they have a value for in the project's columns. Mutates `ws` (run inside a command).
 */
export function attachToProject(ws: Workspace, fragment: Fragment, projectId: Id): void {
  const project = ws.projects[projectId];
  if (!project) {
    return;
  }
  for (const id of Object.keys(fragment.sections ?? {})) {
    if (ws.sections[id]?.projectId === projectId && !project.sectionIds.includes(id)) {
      project.sectionIds.push(id);
    }
  }
  for (const id of Object.keys(fragment.tasks ?? {})) {
    const task = ws.tasks[id];
    if (!task) {
      continue;
    }
    for (const m of task.memberships) {
      const s = ws.sections[m.sectionId];
      if (s && !s.taskIds.includes(id)) {
        s.taskIds.push(id);
      }
    }
    for (const fieldId of Object.keys(task.values)) {
      if (!project.customFieldIds.includes(fieldId)) {
        project.customFieldIds.push(fieldId);
      }
    }
  }
}

/** Field values as plain text that imports again: numbers and dates raw, options by name. */
function cellOf(ws: Workspace, field: CustomField, value: FieldValue | undefined): string {
  if (value == null || value === '') {
    return '';
  }
  if (['number', 'currency', 'percent', 'date', 'text'].includes(field.type)) {
    return String(value);
  }
  if (field.type === 'checkbox') {
    return value ? 'true' : '';
  }
  return queries.fieldText(ws, field, value);
}

export const CSV_HEADER = [
  'Task ID',
  'Name',
  'Section/Column',
  'Assignee',
  'Assignee Email',
  'Start Date',
  'Due Date',
  'Completed',
  'Completed At',
  'Tags',
  'Notes',
  'Parent task',
  'Blocked By',
];

/** A project's tasks (subtasks after their parent) as CSV rows with a header, custom fields by name at the end. */
export function projectRows(ws: Workspace, projectId: Id): string[][] {
  const project = ws.projects[projectId];
  if (!project) {
    return [CSV_HEADER];
  }
  const fields = project.customFieldIds.map((id) => ws.customFields[id]).filter((x): x is CustomField => !!x);
  const rows = queries.projectTasksDeep(ws, projectId).map((t) => {
    const a = t.assigneeId ? ws.users[t.assigneeId] : undefined;
    return [
      t.id,
      t.name,
      t.parentId ? '' : (queries.sectionOf(ws, t.id, projectId)?.name ?? ''),
      a?.name ?? '',
      a?.email ?? '',
      t.startOn ?? '',
      t.dueOn ?? '',
      t.completed ? 'true' : 'false',
      t.completedAt ?? '',
      t.tagIds
        .map((id) => ws.tags[id]?.name ?? '')
        .filter(Boolean)
        .join(', '),
      t.notes,
      t.parentId ? (ws.tasks[t.parentId]?.name ?? '') : '',
      t.dependencyIds
        .map((id) => ws.tasks[id]?.name ?? '')
        .filter(Boolean)
        .join(', '),
      ...fields.map((fl) => cellOf(ws, fl, t.values[fl.id])),
    ];
  });
  return [[...CSV_HEADER, ...fields.map((fl) => fl.name)], ...rows];
}
