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

/** `kept`: keys whose value the user keeps in Ovaro only – they stay apart, whichever side changes. */
export function merge(base: Snapshot | undefined, local: Values, remote: Snapshot, kept: string[] = []): MergeResult {
  const out: MergeResult = { take: [], keep: [], conflicts: [], base: { ...remote, fields: { ...remote.fields } } };
  for (const key of keysOf(base, local, remote)) {
    const [b, l, r] = [valueOf(base, key), valueOf(local, key), valueOf(remote, key)];
    if (same(l, r)) {
      continue;
    }
    if (kept.includes(key)) {
      out.conflicts.push(key);
      setValue(out.base, key, b);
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

/** The keys of a thing whose value the user keeps in Ovaro only. */
export const keptKeys = (links: Links, id: Id): string[] => (links.conflicts[id] ?? []).filter((c) => c.kept).map((c) => c.key);

/** A conflict found again stays kept in Ovaro only while Asana's side is still the one the user saw; an ignored one always. */
function stillKept(links: Links, id: Id, conflict: Conflict): Conflict {
  const old = links.conflicts[id]?.find((c) => c.key === conflict.key);
  const unchanged =
    old && ORDER_KEYS.includes(conflict.key)
      ? mergeOrder([], old.remote as Gid[], conflict.remote as Gid[]) === 'remote' // new tasks there are no new order
      : same(old?.remote, conflict.remote);
  if (old?.ignored) {
    return { ...conflict, kept: true, ignored: true };
  }
  return old?.kept && unchanged ? { ...conflict, kept: true } : conflict;
}

/** Sets the conflicts of a thing; returns how many of them wait for the user. */
export function setConflicts(links: Links, id: Id, conflicts: Conflict[]): number {
  const next = conflicts.map((c) => stillKept(links, id, c));
  if (next.length) {
    links.conflicts[id] = next;
  } else {
    delete links.conflicts[id];
  }
  return next.filter((c) => !c.kept).length;
}

/** Adds a conflict (or replaces the one with the same key); returns 1 when it waits for the user, 0 when it is kept. */
export function addConflict(links: Links, id: Id, conflict: Conflict): number {
  const next = stillKept(links, id, conflict);
  links.conflicts[id] = [...(links.conflicts[id] ?? []).filter((c) => c.key !== conflict.key), next];
  return next.kept ? 0 : 1;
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

/** Keys whose two sides can be merged: text line by line, lists by what each side added or removed. */
export const MERGEABLE = ['name', 'notes', 'tags', 'followers', 'dependencies'] as const;
/** Single values: an empty side takes the other one; when both have one, the user chooses (any value, not just the two). */
export const CHOOSABLE = ['section', 'assignee', 'dueOn', 'startOn'] as const;
export const isMergeable = (key: string): boolean => [...MERGEABLE, ...CHOOSABLE].includes(key as never);
const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length);

/** A list merged on three sides: what either side added comes in, what either side removed goes. */
export function mergeLists(base: unknown, local: unknown, remote: unknown): string[] {
  const [b, l, r] = [base, local, remote].map((x) => new Set((x ?? []) as string[]));
  const out = new Set([...b!, ...l!, ...r!]);
  for (const x of b!) {
    if (!l!.has(x) || !r!.has(x)) {
      out.delete(x);
    }
  }
  return [...out].sort();
}

/** For each line of `a`, the index of the same line in `b` on a longest common subsequence, or -1. */
function matchLines(a: string[], b: string[]): number[] {
  const n = a.length;
  const m = b.length;
  const len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
    }
  }
  const match = new Array<number>(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] === b[j]) {
      match[i++] = j++;
    } else if (len[i + 1]![j]! >= len[i]![j + 1]!) {
      i++;
    } else {
      j++;
    }
  }
  return match;
}

/** One line or list entry of a value, compared with the last sync: added, removed, moved (an order) or the same. */
export interface DiffLine {
  text: string;
  mark: 'added' | 'removed' | 'moved' | 'same';
  /** Where a moved entry was and is now, where a new one in an order is (1 = first). */
  from?: number;
  to?: number;
}

/** Keys whose value is an order of things (gids): moves count, not just what is in it. */
export const ORDER_KEYS = ['taskOrder', 'sectionOrder'];

/** `b` compared with `a` line by line, in order: lines only in `a` are removed, lines only in `b` added. */
export function diffLines(a: string[], b: string[]): DiffLine[] {
  const match = matchLines(a, b);
  const out: DiffLine[] = [];
  let j = 0;
  for (const [i, line] of a.entries()) {
    if (match[i]! < 0) {
      out.push({ text: line, mark: 'removed' });
      continue;
    }
    while (j < match[i]!) {
      out.push({ text: b[j++]!, mark: 'added' });
    }
    out.push({ text: b[j++]!, mark: 'same' });
  }
  while (j < b.length) {
    out.push({ text: b[j++]!, mark: 'added' });
  }
  return out;
}

/**
 * A value as a list, marked against the base (both sides at the last sync): text by line, lists by entry (named via
 * `name`), a single value as the old one removed and the new one added.
 */
export function diffValue(key: string, base: unknown, value: unknown, name: (v: unknown) => string): DiffLine[] {
  if (key === 'name' || key === 'notes') {
    const lines = (v: unknown) => (v == null || v === '' ? [] : String(v).split('\n'));
    return diffLines(lines(base), lines(value));
  }
  if (ORDER_KEYS.includes(key)) {
    const [b, v] = [(base ?? []) as unknown[], (value ?? []) as unknown[]].map((x) => x.map(String)) as [string[], string[]];
    // what keeps its order is the longest run both share; the rest of what is in both moved
    const kept = new Set(matchLines(b, v).filter((j) => j >= 0));
    return [
      ...v.map((x, j): DiffLine => {
        if (!b.includes(x)) {
          return { text: name([x]), mark: 'added', to: j + 1 };
        }
        return kept.has(j) ? { text: name([x]), mark: 'same' } : { text: name([x]), mark: 'moved', from: b.indexOf(x) + 1, to: j + 1 };
      }),
      ...b.filter((x) => !v.includes(x)).map((x): DiffLine => ({ text: name([x]), mark: 'removed' })),
    ];
  }
  if (Array.isArray(value) || Array.isArray(base)) {
    const [b, v] = [(base ?? []) as unknown[], (value ?? []) as unknown[]].map((x) => x.map(String));
    return [
      ...v.map((x): DiffLine => ({ text: name([x]), mark: b!.includes(x) ? 'same' : 'added' })),
      ...b!.filter((x) => !v!.includes(x)).map((x): DiffLine => ({ text: name([x]), mark: 'removed' })),
    ];
  }
  if (same(base, value)) {
    return [{ text: name(value), mark: 'same' }];
  }
  return [
    ...(base == null || base === '' ? [] : [{ text: name(base), mark: 'removed' as const }]),
    ...(value == null || value === '' ? [] : [{ text: name(value), mark: 'added' as const }]),
  ];
}

/**
 * Text merged on three sides, line by line as git does: a part changed on one side only takes that change; a part both
 * changed differently keeps both versions (Ovaro's first) and makes the result not `clean` – the user looks at it.
 */
export function mergeText(base: string, local: string, remote: string): { text: string; clean: boolean } {
  if (local === remote || remote === base) {
    return { text: local, clean: true };
  }
  if (local === base) {
    return { text: remote, clean: true };
  }
  const [b, l, r] = [base, local, remote].map((s) => s.split('\n')) as [string[], string[], string[]];
  const [ml, mr] = [matchLines(b, l), matchLines(b, r)];
  const out: string[] = [];
  let clean = true;
  let [i, li, ri] = [0, 0, 0];
  const hunk = (bEnd: number, lEnd: number, rEnd: number) => {
    const [bp, lp, rp] = [b.slice(i, bEnd), l.slice(li, lEnd), r.slice(ri, rEnd)];
    const [bs, ls, rs] = [bp, lp, rp].map((x) => x.join('\n'));
    if (ls === rs || rs === bs) {
      out.push(...lp);
    } else if (ls === bs) {
      out.push(...rp);
    } else {
      out.push(...lp, ...rp);
      clean = false;
    }
  };
  // stable lines: in all three; between two of them lies a hunk
  for (let k = 0; k <= b.length; k++) {
    const stable = k === b.length || (ml[k]! >= li && mr[k]! >= ri);
    if (!stable) {
      continue;
    }
    const [lEnd, rEnd] = k === b.length ? [l.length, r.length] : [ml[k]!, mr[k]!];
    hunk(k, lEnd, rEnd);
    if (k < b.length) {
      out.push(b[k]!);
    }
    [i, li, ri] = [k + 1, lEnd + 1, rEnd + 1];
  }
  return { text: out.join('\n'), clean };
}

/**
 * Both sides of a conflict merged, or undefined where only one side can win (done, a custom field …). `choose`: two
 * single values – the user picks one, Asana's is proposed.
 */
export function mergeConflict(
  key: string,
  base: unknown,
  local: unknown,
  remote: unknown,
): { value: unknown; clean: boolean; choose?: boolean } | undefined {
  if ((CHOOSABLE as readonly string[]).includes(key)) {
    if (isEmpty(local) !== isEmpty(remote)) {
      return { value: isEmpty(local) ? remote : local, clean: true };
    }
    return { value: remote, clean: false, choose: true };
  }
  if (key === 'name' || key === 'notes') {
    // no base (a value synced before Ovaro knew it): both changed everything
    const m = mergeText(String(base ?? ''), String(local ?? ''), String(remote ?? ''));
    return { value: m.text, clean: m.clean };
  }
  return isMergeable(key) ? { value: mergeLists(base, local, remote), clean: true } : undefined;
}

/** Writes a merged value (in snapshot form: gids) into the task here; false when it cannot be (an unknown section …). */
export function setLocal(ws: Workspace, links: Links, taskId: Id, key: string, value: unknown, now: string): boolean {
  const task = ws.tasks[taskId];
  if (!task) {
    return false;
  }
  const ids = (map: Record<Id, Gid>, exists: (id: Id) => boolean) => {
    const back = invert(map);
    return ((value ?? []) as Gid[])
      .map((g) => (g.startsWith('local:') ? g.slice(6) : back[g]))
      .filter((id): id is Id => !!id && exists(id));
  };
  if (key === 'name') {
    task.name = String(value ?? '');
  } else if (key === 'notes') {
    task.notes = String(value ?? '');
  } else if (key === 'tags') {
    task.tagIds = ids(links.tags, (id) => !!ws.tags[id]);
  } else if (key === 'followers') {
    task.followerIds = ids(links.users, (id) => !!ws.users[id]);
  } else if (key === 'dependencies') {
    task.dependencyIds = ids(links.tasks, (id) => !!ws.tasks[id]);
  } else if (key === 'dueOn' || key === 'startOn') {
    if (value != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      return false;
    }
    task[key] = (value as string | null) ?? undefined;
  } else if (key === 'assignee') {
    const userId = value == null ? undefined : invert(links.users)[String(value)];
    if (value != null && !(userId && ws.users[userId])) {
      return false;
    }
    task.assigneeId = userId;
  } else if (key === 'section') {
    const section = ws.sections[invert(links.sections)[String(value)] ?? ''];
    if (!section) {
      return false;
    }
    // into that section of its project, out of the others there
    for (const s of Object.values(ws.sections).filter((x) => x.projectId === section.projectId)) {
      s.taskIds = s.taskIds.filter((id) => id !== taskId);
    }
    section.taskIds.push(taskId);
    task.memberships = [
      ...task.memberships.filter((m) => m.projectId !== section.projectId),
      { projectId: section.projectId, sectionId: section.id },
    ];
  } else {
    return false;
  }
  task.modifiedAt = now;
  return true;
}
