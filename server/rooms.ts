/**
 * The sync server's logic without I/O (tested on its own): workspaces with their document, revision, members and the
 * last changes. A change is applied per path only where the server's value still equals the value the client saw
 * before – otherwise that path is refused and the client gets the server's value (ADR-007).
 */
import { createHash, randomBytes } from 'node:crypto';

export interface Patch {
  path: string[];
  before: unknown;
  after: unknown;
}

export type Role = 'admin' | 'member' | 'guest';

export interface Room {
  id: string;
  doc: Record<string, unknown>;
  rev: number;
  /** SHA-256 of the token → the person and role it stands for. */
  members: Record<string, { userId: string; role: Role }>;
  /** The last changes, oldest first: a device that was away catches up from here. */
  log: { rev: number; patches: Patch[] }[];
}

/** How many changes a room keeps for devices that were away (older ones get the whole document). */
export const LOG_SIZE = 2000;

export const hash = (token: string): string => createHash('sha256').update(token).digest('hex');
export const newToken = (): string => randomBytes(24).toString('base64url');

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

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

function read(doc: Record<string, unknown>, path: string[]): unknown {
  let node: unknown = doc;
  for (const key of path) {
    if (!isObject(node)) {
      return undefined;
    }
    node = node[key];
  }
  return node;
}

function write(doc: Record<string, unknown>, path: string[], value: unknown): void {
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

/** Paths a device must never send: who "I" am differs per device. */
const local = (path: string[]) => !path.length || path[0] === 'meId' || path[0] === 'id';

/**
 * A new room from an uploaded workspace: one invite token per person of it (admins stay admins, guests read only).
 * Returns the tokens in clear text – the only time they exist outside the devices.
 */
export function createRoom(id: string, doc: Record<string, unknown>): { room: Room; invites: Record<string, string> } {
  const room: Room = { id, doc, rev: 0, members: {}, log: [] };
  const invites: Record<string, string> = {};
  const users = (isObject(doc.users) ? doc.users : {}) as Record<string, { role?: Role }>;
  for (const [userId, user] of Object.entries(users)) {
    invites[userId] = invite(room, userId, user.role ?? 'member');
  }
  return { room, invites };
}

/** A new token for a person of the room. */
export function invite(room: Room, userId: string, role: Role): string {
  const token = newToken();
  room.members[hash(token)] = { userId, role };
  return token;
}

export const memberOf = (room: Room, token: string | undefined) => (token ? room.members[hash(token)] : undefined);

/** The document as one device sees it: with itself as "me". */
export const docFor = (room: Room, userId: string) => ({ ...room.doc, meId: userId });

/**
 * Applies what a device sent: each patch only where the server still has the value the device saw before. Accepted
 * ones get the next revision; refused ones come back with the server's current value.
 */
export function applyChange(
  room: Room,
  patches: Patch[],
): { rev: number; accepted: Patch[]; refused: { path: string[]; value: unknown }[] } {
  const accepted: Patch[] = [];
  const refused: { path: string[]; value: unknown }[] = [];
  for (const p of patches) {
    if (local(p.path)) {
      continue;
    }
    const now = read(room.doc, p.path);
    if (equal(now, p.before) || equal(now, p.after)) {
      write(room.doc, p.path, p.after);
      accepted.push(p);
    } else {
      refused.push({ path: p.path, value: now });
    }
  }
  if (accepted.length) {
    room.rev += 1;
    room.log.push({ rev: room.rev, patches: accepted });
    if (room.log.length > LOG_SIZE) {
      room.log.splice(0, room.log.length - LOG_SIZE);
    }
  }
  return { rev: room.rev, accepted, refused };
}

/** What a device that knows `since` missed, or undefined when the log no longer reaches back (load the document). */
export function changesSince(room: Room, since: number): { rev: number; patches: Patch[] }[] | undefined {
  if (since >= room.rev) {
    return [];
  }
  const first = room.log[0];
  if (!first || first.rev > since + 1) {
    return undefined;
  }
  return room.log.filter((c) => c.rev > since);
}
