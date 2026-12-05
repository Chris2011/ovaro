import {
  COLORS,
  type CustomField,
  type CustomFieldType,
  type FieldValue,
  type Id,
  type Project,
  type Task,
  type Workspace,
} from '@/plugin-api';
import { invert, type Links } from './types';

/**
 * Custom field values from Asana's own project CSV export ("Export project as CSV"). The API hides custom fields
 * from free plans, the export still has them: every column that is not task data is a field. Rows are matched to
 * mirrored tasks by "Task ID" (the Asana gid) – or by task name in a copy of the project; fields are found by name in
 * the project or the field library, or created in the library.
 */

/** Columns of the export that hold task data, not custom fields (lower case). */
const STANDARD = new Set([
  'task id',
  'created at',
  'completed at',
  'last modified',
  'name',
  'section/column',
  'assignee',
  'assignee email',
  'start date',
  'due date',
  'tags',
  'notes',
  'projects',
  'parent task',
  'parent task id',
  'blocked by (dependencies)',
  'blocking (dependencies)',
  'created by',
]);

export interface CsvFieldsResult {
  fields: number;
  values: number;
  matched: number;
  unmatched: number;
}

const NUMBER = /^-?\d+(?:[.,]\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Type of a new field from its values: numbers, dates, a few repeating labels (enum) or text. */
export function guessType(values: string[]): CustomFieldType {
  const filled = values.filter(Boolean);
  if (!filled.length) {
    return 'text';
  }
  if (filled.every((v) => NUMBER.test(v))) {
    return 'number';
  }
  if (filled.every((v) => DATE.test(v))) {
    return 'date';
  }
  const distinct = new Set(filled);
  return distinct.size <= 25 && distinct.size * 2 <= filled.length + 1 && filled.every((v) => v.length <= 40) ? 'enum' : 'text';
}

/** The project a task lives in (subtasks: the one of their top-level task). */
function projectOf(ws: Workspace, task: Task): Id | undefined {
  let t: Task | undefined = task;
  while (t?.parentId) {
    t = ws.tasks[t.parentId];
  }
  return t?.memberships.find((m) => ws.projects[m.projectId]?.kind === 'project')?.projectId;
}

export interface CsvFieldsOptions {
  /**
   * Match the rows by task name (and parent task name) in this project instead of by Task ID – for a project that is
   * a copy of the exported one. Tasks with the same name are matched in order.
   */
  projectId?: Id;
  /** Take only these columns (by name). */
  columns?: string[];
}

const key = (parent: string, name: string) => `${parent.trim().toLowerCase()}\n${name.trim().toLowerCase()}`;

/** Stands for "any parent": a copy may have a subtask as a top-level task or under another parent. */
const ANY = '\u0000';

/** The tasks of a project and all their subtasks, by parent name + name and by name alone, in project order. */
function tasksByName(ws: Workspace, projectId: Id): Map<string, Task[]> {
  const out = new Map<string, Task[]>();
  const push = (k: string, t: Task) => out.set(k, [...(out.get(k) ?? []), t]);
  const add = (t: Task, parent: string) => {
    push(key(parent, t.name), t);
    push(key(ANY, t.name), t);
    t.subtaskIds.forEach((id) => ws.tasks[id] && add(ws.tasks[id]!, t.name));
  };
  for (const sid of ws.projects[projectId]?.sectionIds ?? []) {
    ws.sections[sid]?.taskIds.forEach((id) => ws.tasks[id] && add(ws.tasks[id]!, ''));
  }
  return out;
}

/** Writes the field values of an export (rows incl. header) into the workspace. Mutates `ws`. */
export function applyCsvFields(
  ws: Workspace,
  links: Links,
  rows: string[][],
  newId: () => Id,
  options: CsvFieldsOptions = {},
): CsvFieldsResult {
  const [header = [], ...body] = rows;
  const column = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name);
  let hits: { task: Task; row: string[] }[];
  let project: Project | undefined;
  if (options.projectId) {
    project = ws.projects[options.projectId];
    const nameCol = column('name');
    if (!project || nameCol < 0) {
      throw new Error('No "Name" column or no such project');
    }
    const parentCol = column('parent task');
    const byName = tasksByName(ws, project.id);
    const used = new Set<Task>();
    const take = (k: string) => {
      const task = byName.get(k)?.find((t) => !used.has(t));
      if (task) {
        used.add(task);
      }
      return task;
    };
    // same parent and name first; then, for the rest, the same name anywhere in the project
    const exact = body.map((row) => take(key(row[parentCol] ?? '', row[nameCol] ?? '')));
    hits = body.flatMap((row, i) => {
      const task = exact[i] ?? take(key(ANY, row[nameCol] ?? ''));
      return task ? [{ task, row }] : [];
    });
  } else {
    const idColumn = column('task id');
    if (idColumn < 0) {
      throw new Error('No "Task ID" column – is this an Asana project export?');
    }
    const taskIds = invert(links.tasks);
    hits = body.flatMap((row) => {
      const task = ws.tasks[taskIds[row[idColumn]?.trim() ?? ''] ?? ''];
      return task ? [{ task, row }] : [];
    });
    const projectId = hits.map((h) => projectOf(ws, h.task)).find(Boolean);
    project = projectId ? ws.projects[projectId] : undefined;
  }
  const result: CsvFieldsResult = { fields: 0, values: 0, matched: hits.length, unmatched: body.length - hits.length };
  if (!project) {
    return result;
  }

  // columns by name; two fields with the same name become one (the first filled cell of a row wins)
  const wanted = options.columns?.map((c) => c.trim().toLowerCase());
  const groups = new Map<string, { label: string; cols: number[] }>();
  header.forEach((name, col) => {
    const label = name.trim();
    const id = label.toLowerCase();
    if (label && !STANDARD.has(id) && (!wanted || wanted.includes(id))) {
      groups.set(id, { label, cols: [...(groups.get(id)?.cols ?? []), col] });
    }
  });

  for (const { label, cols } of groups.values()) {
    const cells = hits.map((h) => cols.map((c) => h.row[c]?.trim() ?? '').find(Boolean) ?? '');
    if (!cells.some(Boolean)) {
      continue;
    }
    // the project's field of that name, else one of the library, else a new library field (shared by all projects)
    const named = (f: CustomField | undefined): f is CustomField => !!f && f.name.toLowerCase() === label.toLowerCase();
    let field =
      project.customFieldIds.map((id) => ws.customFields[id]).find(named) ??
      Object.values(ws.customFields).find((f) => named(f) && f.scope === 'library');
    if (!field) {
      const id = newId();
      field = { id, name: label, description: '', type: guessType(cells), options: [], precision: 0, scope: 'library' };
      ws.customFields[id] = field;
      result.fields++;
    }
    if (!project.customFieldIds.includes(field.id)) {
      project.customFieldIds.push(field.id);
    }
    const target = field;
    const optionOf = (text: string): Id => {
      const found = target.options.find((o) => o.name.toLowerCase() === text.toLowerCase());
      if (found) {
        return found.id;
      }
      const id = newId();
      target.options.push({ id, name: text, color: COLORS[(target.options.length + 1) % COLORS.length]!, enabled: true });
      return id;
    };
    hits.forEach((h, i) => {
      const text = cells[i]!;
      if (!text) {
        return;
      }
      let value: FieldValue;
      switch (target.type) {
        case 'number':
        case 'currency':
        case 'percent':
          value = NUMBER.test(text) ? Number(text.replace(',', '.')) : null;
          if (value !== null) {
            target.precision = Math.max(target.precision, text.split(/[.,]/)[1]?.length ?? 0);
          }
          break;
        case 'enum':
          value = optionOf(text);
          break;
        case 'multi_enum':
          value = text.split(', ').filter(Boolean).map(optionOf);
          break;
        case 'checkbox':
          value = /^(true|yes|ja|1|x)$/i.test(text);
          break;
        case 'people':
        case 'formula':
        case 'reference':
          value = null;
          break;
        default:
          value = text;
      }
      if (value !== null) {
        h.task.values[target.id] = value;
        result.values++;
      }
    });
  }
  return result;
}
