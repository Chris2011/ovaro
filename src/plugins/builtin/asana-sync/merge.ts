import type { Id, Workspace } from '@/plugin-api';
import { invert, type Conflict, type Gid, type Links, type Snapshot } from './types';

/**
 * The three-way merge of the sync: each value is compared on three sides – Ovaro now, Asana now, and the common base
 * (both sides at the last sync). Changed on one side only: that side wins. Changed on both sides differently, or no
 * base to tell: a conflict – nothing is overwritten until the user picks a side.
 */

/** Keys compared one by one; custom fields go as `field:<gid>`. */
export const MERGE_KEYS = [
  'name',
  'notes',
  'completed',
  'dueOn',
  'startOn',
  'assignee',
  'section',
  'parent',
  'tags',
  'dependencies',
  'followers',
  'liked',
] as const;

export type Values = Omit<Snapshot, 'remoteModifiedAt'>;

/** A key's value; a custom field without a value is null, a key the snapshot does not know (yet) is undefined. */
export function valueOf(s: Partial<Values> | undefined, key: string): unknown {
  if (!s) {
    return undefined;
  }
  if (key.startsWith('field:')) {
    return s.fields ? (s.fields[key.slice(6)] ?? null) : undefined;
  }
  return s[key as keyof Values];
}

export function setValue(s: Values, key: string, value: unknown): void {
  if (key.startsWith('field:')) {
    if (value == null) {
      delete s.fields[key.slice(6)];
    } else {
      s.fields[key.slice(6)] = value;
    }
  } else {
    (s as unknown as Record<string, unknown>)[key] = value;
  }
}

/** Equal as JSON; a missing value counts as null. */
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The merge keys plus one `field:<gid>` for every field any of the snapshots has. */
export function keysOf(...snapshots: (Partial<Values> | undefined)[]): string[] {
  const gids = new Set(snapshots.flatMap((s) => Object.keys(s?.fields ?? {})));
  return [...MERGE_KEYS, ...[...gids].map((g) => `field:${g}`)];
}

export interface MergeResult {
  /** Changed only in Asana: Ovaro takes it. */
  take: string[];
  /** Changed only here: stays, the push sends it. */
  keep: string[];
  /** Changed on both sides differently, or no base to tell: waits for the user. */
  conflicts: string[];
  /** The new base: Asana's values, except where a change here or a conflict is still open. */
  base: Snapshot;
}

export function merge(base: Snapshot | undefined, local: Values, remote: Snapshot): MergeResult {
  const out: MergeResult = { take: [], keep: [], conflicts: [], base: { ...remote, fields: { ...remote.fields } } };
  for (const key of keysOf(base, local, remote)) {
    const [b, l, r] = [valueOf(base, key), valueOf(local, key), valueOf(remote, key)];
    if (same(l, r)) {
      continue;
    }
    // followers only come in as additions: nothing to take when Ovaro has all of Asana's already
    if (key === 'followers' && ((r ?? []) as string[]).every((g) => ((l ?? []) as string[]).includes(g))) {
      if (b !== undefined && same(l, b)) {
        setValue(out.base, key, b);
      }
      continue;
    }
    // followers are only ever added on a pull (never removed here), so an unknown base loses nothing
    if (b === undefined && (l == null || l === false || (Array.isArray(l) && !l.length) || key === 'followers')) {
      // a value synced since a newer version and empty here: nothing here to lose
      out.take.push(key);
      continue;
    } else if (b === undefined) {
      out.conflicts.push(key);
    } else if (same(l, b)) {
      out.take.push(key);
      continue;
    } else if (same(r, b)) {
      out.keep.push(key);
    } else {
      out.conflicts.push(key);
    }
    setValue(out.base, key, b);
  }
  return out;
}

/** The custom field's name for `field:<gid>`. */
export function fieldLabel(ws: Workspace, links: Links, key: string): string | undefined {
  return key.startsWith('field:') ? ws.customFields[invert(links.fields)[key.slice(6)] ?? '']?.name : undefined;
}

/** A value in snapshot form (gids) as text for people: names of people, sections, tags and options. */
export function describe(ws: Workspace, links: Links, key: string, value: unknown): string {
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) {
    return '—';
  }
  const local = (map: Record<string, Gid>, gid: unknown): Id | undefined => invert(map)[String(gid)];
  const short = (text: string) => (text.length > 160 ? `${text.slice(0, 160)}…` : text);
  switch (key) {
    case 'completed':
      return value ? '✓' : '○';
    case 'notes':
      return short(String(value));
    case 'assignee':
      return ws.users[local(links.users, value) ?? '']?.name ?? String(value);
    case 'section':
      return ws.sections[local(links.sections, value) ?? '']?.name ?? String(value);
    case 'parent':
      return ws.tasks[local(links.tasks, value) ?? '']?.name ?? String(value);
    case 'followers':
      return (value as string[]).map((g) => ws.users[local(links.users, g) ?? '']?.name ?? g).join(', ');
    case 'liked':
      return value ? '♥' : '♡';
    case 'dependencies':
      return (value as string[]).map((g) => ws.tasks[local(links.tasks, g) ?? '']?.name ?? g).join(', ');
    case 'tags':
      return (value as string[])
        .map((g) => ws.tags[g.startsWith('local:') ? g.slice(6) : (local(links.tags, g) ?? '')]?.name ?? g)
        .join(', ');
  }
  if (key.startsWith('field:')) {
    const field = ws.customFields[local(links.fields, key.slice(6)) ?? ''];
    const one = (g: unknown) =>
      field?.type === 'people'
        ? (ws.users[local(links.users, g) ?? '']?.name ?? String(g))
        : (field?.options.find((o) => o.id === local(links.options, g))?.name ?? String(g));
    if (field && ['enum', 'multi_enum', 'people'].includes(field.type)) {
      return (Array.isArray(value) ? value : [value]).map(one).join(', ');
    }
  }
  return short(String(value));
}

/**
 * Which order wins, compared on the items both sides have (moves in and out do not count): Asana's when only it
 * changed (or nothing did), Ovaro's when only it changed, a conflict when both did differently.
 */
export function mergeOrder(base: Gid[] | undefined, local: Gid[], remote: Gid[]): 'remote' | 'local' | 'conflict' {
  const common = new Set(local.filter((g) => remote.includes(g)));
  const [l, r] = [local.filter((g) => common.has(g)), remote.filter((g) => common.has(g))];
  if (same(l, r) || !base) {
    return 'remote';
  }
  const b = base.filter((g) => common.has(g));
  return same(l, b) ? 'remote' : same(r, b) ? 'local' : 'conflict';
}

/** The conflicts still open for a thing, by key. */
export const openKeys = (links: Links, id: Id): Set<string> => new Set((links.conflicts[id] ?? []).map((c) => c.key));

/** Adds a conflict (or replaces the one with the same key). */
export function addConflict(links: Links, id: Id, conflict: Conflict): void {
  links.conflicts[id] = [...(links.conflicts[id] ?? []).filter((c) => c.key !== conflict.key), conflict];
}

export function setConflicts(links: Links, id: Id, conflicts: Conflict[]): void {
  if (conflicts.length) {
    links.conflicts[id] = conflicts;
  } else {
    delete links.conflicts[id];
  }
}

export function dropConflict(links: Links, id: Id, key: string): void {
  setConflicts(
    links,
    id,
    (links.conflicts[id] ?? []).filter((c) => c.key !== key),
  );
}

/**
 * Resolves a value conflict by moving the base: keeping Ovaro's value makes Asana's the base (so this side counts as
 * changed and the push sends it); taking Asana's makes Ovaro's the base (so the next pull takes Asana's).
 */
export function resolveBase(links: Links, id: Id, conflict: Conflict, keep: 'ovaro' | 'asana'): void {
  const base = keep === 'ovaro' ? conflict.remote : conflict.local;
  if (conflict.key === 'sectionOrder' || conflict.key === 'taskOrder') {
    links.order[id] = (base as Gid[]) ?? [];
  } else if (['projectName', 'sectionName', 'projectColor', 'projectNotes'].includes(conflict.key)) {
    links.names[id] = String(base ?? '');
  } else if (links.snapshots[id]) {
    setValue(links.snapshots[id], conflict.key, base);
  }
  dropConflict(links, id, conflict.key);
}
