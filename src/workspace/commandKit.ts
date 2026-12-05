import { AppError } from '@/shared/errors';
import { newId } from './schema';
import type { Id, Ref, Task, Workspace } from './types';

/** Shared helpers of the workspace commands: look-ups that fail with a code, the activity log, timestamps. */

type RecordKey =
  | 'users'
  | 'teams'
  | 'projects'
  | 'sections'
  | 'tasks'
  | 'customFields'
  | 'tags'
  | 'stories'
  | 'goals'
  | 'portfolios'
  | 'messages'
  | 'rules'
  | 'forms'
  | 'templates'
  | 'pages'
  | 'statusUpdates'
  | 'timeEntries'
  | 'attachments'
  | 'notifications'
  | 'tables'
  | 'dashboards'
  | 'messages';

/** The entity `id` of `ws[key]`, or an `AppError` `<entity>.notFound`. */
export function need<K extends RecordKey>(ws: Workspace, key: K, id: Id | undefined): NonNullable<Workspace[K][string]> {
  const item = id ? (ws[key] as Record<string, unknown>)[id] : undefined;
  if (!item) {
    throw new AppError(`${key}.notFound`, `${key} "${id}" not found`, { id: String(id) });
  }
  return item as NonNullable<Workspace[K][string]>;
}

export const stamp = (): string => new Date().toISOString();

export function touch(task: Task): void {
  task.modifiedAt = stamp();
}

/** Adds a line to the activity feed of `target` (an i18n key below `activity.` plus params). */
export function logActivity(ws: Workspace, target: Ref, key: string, params: Record<string, string> = {}): void {
  const id = newId();
  ws.stories[id] = { id, target, kind: 'activity', authorId: ws.meId, text: `activity.${key}`, params, createdAt: stamp(), likes: [] };
}

export function nonEmpty(value: unknown, code: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) {
    throw new AppError(code, 'Text must not be empty');
  }
  return text;
}

/** Removes `id` from an array in place. */
export function without(list: Id[], id: Id): void {
  const i = list.indexOf(id);
  if (i >= 0) {
    list.splice(i, 1);
  }
}

/** Inserts `id` at `index` (end when undefined or out of range), removing an earlier copy. */
export function insertAt(list: Id[], id: Id, index?: number): void {
  without(list, id);
  const at = index == null || index < 0 || index > list.length ? list.length : index;
  list.splice(at, 0, id);
}

/** `@[Name](user:<id>)` mentions in Markdown text. */
export const mentionsIn = (text: string): Id[] => [...text.matchAll(/@\[[^\]]*\]\(user:([^)]+)\)/g)].map((m) => m[1]!);
