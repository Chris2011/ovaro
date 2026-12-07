/**
 * A workspace document on the server, without I/O (tested on its own, ADR-010): how it is cut into rows, put back
 * together, who may change what, and how a change is applied. A change is applied per path only where the server's
 * value still equals the value the client saw before – otherwise that path is refused and the client gets the
 * server's value (ADR-007).
 */
export interface Patch {
  path: string[];
  before: unknown;
  after: unknown;
}

export type Role = 'admin' | 'member' | 'guest';

/** The workspace's root values (name, lists …) and the names of its collections (`$collections`). */
export type Root = Record<string, unknown> & { $collections?: string[] };

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Deep equality of plain JSON values (missing and undefined count as the same). */
export function equal(a: unknown, b: unknown): boolean {
  if ((a ?? null) === (b ?? null)) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  }
  if (isObject(a) && isObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => equal(a[k], b[k]));
  }
  return false;
}

export function read(doc: Record<string, unknown>, path: string[]): unknown {
  let node: unknown = doc;
  for (const key of path) {
    if (!isObject(node)) {
      return undefined;
    }
    node = node[key];
  }
  return node;
}

export function write(doc: Record<string, unknown>, path: string[], value: unknown): void {
  let node = doc;
  for (const key of path.slice(0, -1)) {
    if (!isObject(node[key])) {
      node[key] = {};
    }
    node = node[key] as Record<string, unknown>;
  }
  const last = path.at(-1)!;
  if (value === undefined) {
    delete node[last];
  } else {
    node[last] = value;
  }
}

/** Who "I" am and the document's own id differ per person: never stored, never sent. */
export const LOCAL = new Set(['meId', 'id']);

/** Cuts a document into its root values and its collections (every top-level object: one row per key). */
export function split(doc: Record<string, unknown>): { root: Root; collections: Record<string, Record<string, unknown>> } {
  const root: Root = {};
  const collections: Record<string, Record<string, unknown>> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (LOCAL.has(key)) {
      continue;
    }
    if (isObject(value)) {
      collections[key] = value;
    } else {
      root[key] = value;
    }
  }
  root.$collections = Object.keys(collections);
  return { root, collections };
}

/** Puts a document together again from its root and rows. */
export function assemble(root: Root, rows: { collection: string; id: string; value: unknown }[]): Record<string, unknown> {
  const { $collections = [], ...rest } = root;
  const doc: Record<string, unknown> = { ...rest };
  for (const name of $collections) {
    doc[name] = {};
  }
  for (const row of rows) {
    ((doc[row.collection] ??= {}) as Record<string, unknown>)[row.id] = row.value;
  }
  return doc;
}

/** Where a patch writes: a row of a collection, a whole collection, or a root value. */
export type Target =
  | { kind: 'row'; collection: string; id: string }
  | { kind: 'collection'; collection: string }
  | { kind: 'root'; key: string };

export function targetOf(root: Root, patch: Patch): Target {
  const [key, id] = patch.path as [string, string | undefined];
  const isCollection = (root.$collections ?? []).includes(key) || (!(key in root) && (patch.path.length > 1 || isObject(patch.after)));
  if (!isCollection) {
    return { kind: 'root', key };
  }
  return id === undefined ? { kind: 'collection', collection: key } : { kind: 'row', collection: key, id };
}

/** The person of the document with this e-mail address (case does not matter), if any. */
export function personOf(users: Record<string, unknown>, email: string): { id: string; role: Role } | undefined {
  const wanted = email.trim().toLowerCase();
  for (const [id, user] of Object.entries(users)) {
    if (isObject(user) && typeof user.email === 'string' && user.email.trim().toLowerCase() === wanted) {
      const role = user.role === 'admin' || user.role === 'guest' ? user.role : 'member';
      return { id, role };
    }
  }
  return undefined;
}

/**
 * May this person make this change? Guests change nothing. Only admins change a person's role or e-mail address (the
 * address decides who may open the workspace) or remove a person; members may add people (that is how they invite).
 * Task numbers belong to the server.
 */
export function allowed(patch: Patch, role: Role): boolean {
  if (role === 'guest' || LOCAL.has(patch.path[0] ?? '') || !patch.path.length) {
    return false;
  }
  const [key, id, field] = patch.path;
  if (key === 'tasks' && field === 'number') {
    return false;
  }
  if (key !== 'users' || role === 'admin') {
    return true;
  }
  if (id === undefined) {
    return false;
  }
  if (field === undefined) {
    // a new person, not an admin: yes (an invitation); removing or replacing one: no
    return patch.before == null && isObject(patch.after) && patch.after.role !== 'admin';
  }
  return field !== 'role' && field !== 'email';
}

/**
 * Applies a change to a document (the rows it touches): each patch only where the person may make it and the
 * document still has the value they saw before. New tasks get the next number (`nextNumber`); the client learns
 * them through `amended`.
 */
export function applyChange(
  doc: Record<string, unknown>,
  patches: Patch[],
  role: Role,
  nextNumber: () => number,
): { accepted: Patch[]; refused: { path: string[]; value: unknown }[]; amended: { path: string[]; value: unknown }[] } {
  const accepted: Patch[] = [];
  const refused: { path: string[]; value: unknown }[] = [];
  const amended: { path: string[]; value: unknown }[] = [];
  for (const p of patches) {
    if (!Array.isArray(p.path) || !p.path.every((k) => typeof k === 'string')) {
      continue;
    }
    const now = read(doc, p.path);
    if (!allowed(p, role) || !(equal(now, p.before) || equal(now, p.after))) {
      if (!LOCAL.has(p.path[0] ?? '')) {
        refused.push({ path: p.path, value: now });
      }
      continue;
    }
    let after = p.after;
    if (p.path.length === 2 && p.path[0] === 'tasks' && p.before == null && isObject(after) && typeof after.number !== 'number') {
      const number = nextNumber();
      after = { ...after, number };
      amended.push({ path: [...p.path, 'number'], value: number });
    }
    write(doc, p.path, after);
    accepted.push({ ...p, after });
  }
  return { accepted, refused, amended };
}

/** Gives every task without a number one, oldest first (an uploaded workspace); returns the last number used. */
export function numberTasks(tasks: Record<string, unknown>, from: number): number {
  let n = from;
  const without = Object.values(tasks)
    .filter((t): t is Record<string, unknown> => isObject(t) && typeof t.number !== 'number')
    .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));
  for (const task of without) {
    task.number = ++n;
  }
  return n;
}

/** The highest task number in a document (numbers never repeat in a workspace). */
export const highestNumber = (tasks: Record<string, unknown>): number =>
  Object.values(tasks).reduce<number>((max, t) => (isObject(t) && typeof t.number === 'number' && t.number > max ? t.number : max), 0);
