/**
 * Workspaces in the database (ADR-010): who may open which (a person of the document with the account's e-mail
 * address), loading, creating, changing and deleting. Changes of one workspace run one after the other (its row is
 * locked), each gets the next revision and stays in `changes`, so devices that were away catch up.
 */
import { tx, type Db, type Tx } from './db.ts';
import {
  applyChange,
  assemble,
  highestNumber,
  isObject,
  numberTasks,
  personOf,
  split,
  targetOf,
  type Patch,
  type Role,
  type Root,
} from './workspaceDoc.ts';

export interface Account {
  id: string;
  email: string;
  name: string;
}

/** How many changes a workspace keeps for devices that were away (older ones load the whole document). */
const LOG_SIZE = 5000;

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The person this account is in the workspace, or undefined when it may not open it. */
export async function memberOf(c: Tx | Db, workspaceId: string, email: string): Promise<{ personId: string; role: Role } | undefined> {
  const { rows } = await c.query<{ id: string; value: Record<string, unknown> }>(
    `select id, value from records where workspace_id = $1 and collection = 'users' and lower(value->>'email') = lower($2)`,
    [workspaceId, email],
  );
  const person = personOf(Object.fromEntries(rows.map((r) => [r.id, r.value])), email);
  return person && { personId: person.id, role: person.role };
}

/** The workspaces this account is a person of, newest first. */
export async function listWorkspaces(db: Db, account: Account): Promise<{ id: string; name: string; updatedAt: string }[]> {
  const { rows } = await db.query<{ id: string; name: string; updated_at: Date }>(
    `select w.id, coalesce(w.root->>'name', '') as name, w.updated_at
       from workspaces w
      where exists (select 1 from records r
                     where r.workspace_id = w.id and r.collection = 'users' and lower(r.value->>'email') = lower($1))
      order by w.updated_at desc`,
    [account.email],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, updatedAt: r.updated_at.toISOString() }));
}

/** The whole document as this account sees it (with itself as "me"), its revision and the account's role. */
export async function loadWorkspace(db: Db, account: Account, workspaceId: string) {
  const member = await memberOf(db, workspaceId, account.email);
  if (!member) {
    throw new HttpError(404, 'unknown workspace');
  }
  const ws = await db.query<{ root: Root; rev: string }>('select root, rev from workspaces where id = $1', [workspaceId]);
  const rows = await db.query<{ collection: string; id: string; value: unknown }>(
    'select collection, id, value from records where workspace_id = $1',
    [workspaceId],
  );
  const doc = { ...assemble(ws.rows[0]!.root, rows.rows), id: workspaceId, meId: member.personId };
  return { doc, rev: Number(ws.rows[0]!.rev), role: member.role };
}

/**
 * Stores a new workspace (empty, or one uploaded from a browser or a backup). The account becomes its admin: the
 * person `meId` gets the account's e-mail address. Tasks without a number get one.
 */
export async function createWorkspace(db: Db, account: Account, doc: Record<string, unknown>): Promise<{ id: string; rev: number }> {
  const id = typeof doc.id === 'string' && /^[\w-]{6,64}$/.test(doc.id) ? doc.id : '';
  const users = isObject(doc.users) ? doc.users : undefined;
  const me = typeof doc.meId === 'string' && users && isObject(users[doc.meId]) ? (users[doc.meId] as Record<string, unknown>) : undefined;
  if (!id || !me || typeof doc.name !== 'string') {
    throw new HttpError(400, 'a workspace document with id, name, meId and users is needed');
  }
  me.email = account.email;
  me.role = 'admin';
  if (!me.name) {
    me.name = account.name;
  }
  const tasks = isObject(doc.tasks) ? doc.tasks : {};
  const counter = numberTasks(tasks, highestNumber(tasks));
  const { root, collections } = split(doc);
  return tx(db, async (c) => {
    const exists = await c.query('select 1 from workspaces where id = $1', [id]);
    if (exists.rows.length) {
      throw new HttpError(409, 'a workspace with this id exists');
    }
    await c.query('insert into workspaces (id, root, task_counter, created_by) values ($1, $2, $3, $4)', [
      id,
      JSON.stringify(root),
      counter,
      account.id,
    ]);
    for (const [collection, records] of Object.entries(collections)) {
      for (const [key, value] of Object.entries(records)) {
        if (value !== undefined) {
          await c.query('insert into records (workspace_id, collection, id, value) values ($1, $2, $3, $4)', [
            id,
            collection,
            key,
            JSON.stringify(value),
          ]);
        }
      }
    }
    return { id, rev: 0 };
  });
}

/** Deletes a workspace with everything in it (admins only). */
export async function deleteWorkspace(db: Db, account: Account, workspaceId: string): Promise<void> {
  const member = await memberOf(db, workspaceId, account.email);
  if (!member) {
    throw new HttpError(404, 'unknown workspace');
  }
  if (member.role !== 'admin') {
    throw new HttpError(403, 'admins only');
  }
  await db.query('delete from workspaces where id = $1', [workspaceId]);
}

export interface ChangeResult {
  rev: number;
  accepted: Patch[];
  refused: { path: string[]; value: unknown }[];
  amended: { path: string[]; value: unknown }[];
}

/** Applies what a device sent (see `applyChange`) and stores the accepted part as the next revision. */
export async function changeWorkspace(db: Db, account: Account, workspaceId: string, patches: Patch[]): Promise<ChangeResult> {
  return tx(db, async (c) => {
    const ws = await c.query<{ root: Root; rev: string; task_counter: string }>(
      'select root, rev, task_counter from workspaces where id = $1 for update',
      [workspaceId],
    );
    const member = ws.rows.length ? await memberOf(c, workspaceId, account.email) : undefined;
    if (!member) {
      throw new HttpError(404, 'unknown workspace');
    }
    if (member.role === 'guest') {
      throw new HttpError(403, 'guests read only');
    }
    const root = ws.rows[0]!.root;
    let counter = Number(ws.rows[0]!.task_counter);
    // the part of the document the patches touch: root values, whole collections or single rows
    const targets = patches.filter((p) => Array.isArray(p.path) && p.path.length).map((p) => targetOf(root, p));
    const doc: Record<string, unknown> = { ...root };
    delete doc.$collections;
    for (const name of root.$collections ?? []) {
      doc[name] = {};
    }
    const wholes = [...new Set(targets.filter((t) => t.kind === 'collection').map((t) => t.collection))];
    const rows = targets.filter((t) => t.kind === 'row');
    if (wholes.length || rows.length) {
      const found = await c.query<{ collection: string; id: string; value: unknown }>(
        `select collection, id, value from records
          where workspace_id = $1 and (collection = any($2) or (collection, id) in (select * from unnest($3::text[], $4::text[])))`,
        [workspaceId, wholes, rows.map((r) => r.collection), rows.map((r) => r.id)],
      );
      for (const row of found.rows) {
        ((doc[row.collection] ??= {}) as Record<string, unknown>)[row.id] = row.value;
      }
    }

    const result = applyChange(doc, patches, member.role, () => ++counter);
    if (!result.accepted.length) {
      return { rev: Number(ws.rows[0]!.rev), ...result };
    }
    // write back what changed
    const nextRoot: Root = { ...root, $collections: [...(root.$collections ?? [])] };
    const dirty = new Map<string, Set<string> | 'all'>();
    for (const p of result.accepted) {
      const t = targetOf(root, p);
      if (t.kind === 'root') {
        if (isObject(p.after) && p.path.length === 1) {
          // a root value that becomes an object is a collection from now on
          nextRoot.$collections!.push(t.key);
          delete nextRoot[t.key];
          dirty.set(t.key, 'all');
        } else {
          nextRoot[t.key] = doc[t.key];
          if (doc[t.key] === undefined) {
            delete nextRoot[t.key];
          }
        }
      } else if (t.kind === 'collection') {
        dirty.set(t.collection, 'all');
        if (!nextRoot.$collections!.includes(t.collection)) {
          nextRoot.$collections!.push(t.collection);
        }
      } else {
        const set = dirty.get(t.collection);
        if (set !== 'all') {
          dirty.set(t.collection, (set ?? new Set()).add(t.id));
        }
        if (!nextRoot.$collections!.includes(t.collection)) {
          nextRoot.$collections!.push(t.collection);
        }
      }
    }
    for (const [collection, ids] of dirty) {
      const records = (isObject(doc[collection]) ? doc[collection] : {}) as Record<string, unknown>;
      if (ids === 'all') {
        await c.query('delete from records where workspace_id = $1 and collection = $2', [workspaceId, collection]);
      }
      for (const id of ids === 'all' ? Object.keys(records) : ids) {
        const value = records[id];
        if (value === undefined) {
          await c.query('delete from records where workspace_id = $1 and collection = $2 and id = $3', [workspaceId, collection, id]);
        } else {
          await c.query(
            `insert into records (workspace_id, collection, id, value) values ($1, $2, $3, $4)
             on conflict (workspace_id, collection, id) do update set value = excluded.value`,
            [workspaceId, collection, id, JSON.stringify(value)],
          );
        }
      }
    }
    const rev = Number(ws.rows[0]!.rev) + 1;
    await c.query('update workspaces set root = $2, rev = $3, task_counter = $4, updated_at = now() where id = $1', [
      workspaceId,
      JSON.stringify(nextRoot),
      rev,
      counter,
    ]);
    await c.query('insert into changes (workspace_id, rev, user_id, patches) values ($1, $2, $3, $4)', [
      workspaceId,
      rev,
      account.id,
      JSON.stringify(result.accepted),
    ]);
    if (rev % 100 === 0) {
      await c.query('delete from changes where workspace_id = $1 and rev <= $2', [workspaceId, rev - LOG_SIZE]);
    }
    return { rev, ...result };
  });
}

/** What a device that knows revision `since` missed, or undefined when the log no longer reaches back. */
export async function changesSince(db: Db, workspaceId: string, since: number): Promise<{ rev: number; patches: Patch[] }[] | undefined> {
  const ws = await db.query<{ rev: string }>('select rev from workspaces where id = $1', [workspaceId]);
  const rev = Number(ws.rows[0]?.rev ?? 0);
  if (since >= rev) {
    return [];
  }
  const { rows } = await db.query<{ rev: string; patches: Patch[] }>(
    'select rev, patches from changes where workspace_id = $1 and rev > $2 order by rev',
    [workspaceId, since],
  );
  if (!rows.length || Number(rows[0]!.rev) !== since + 1) {
    return undefined;
  }
  return rows.map((r) => ({ rev: Number(r.rev), patches: r.patches }));
}

/** May this account open the workspace (for the live stream)? */
export const canOpen = async (db: Db, account: Account, workspaceId: string): Promise<boolean> =>
  !!(await memberOf(db, workspaceId, account.email));
