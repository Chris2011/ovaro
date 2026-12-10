/**
 * The database of Ovaro (ADR-010): PostgreSQL. A workspace is a document; it is kept as one row per record
 * (`records`: a task, a project, a person …, its value JSONB, any shape) plus its root values (name, lists), so a
 * change writes only what it touches. Of attached files it keeps only what they are (`files`). Accounts, sessions, per-person settings and plugin data have tables of their own.
 */
import { Pool, type PoolClient } from 'pg';

export type Db = Pool;
export type Tx = PoolClient;

/** The steps of the schema, oldest first; each runs once (`schema_version` remembers how many ran). */
const STEPS = [
  `create table users (
     id uuid primary key default gen_random_uuid(),
     email text not null unique,
     name text not null default '',
     picture text,
     created_at timestamptz not null default now()
   );
   create table identities (
     provider text not null,
     subject text not null,
     user_id uuid not null references users on delete cascade,
     primary key (provider, subject)
   );
   create table sessions (
     hash text primary key,
     user_id uuid not null references users on delete cascade,
     expires_at timestamptz not null
   );
   create table workspaces (
     id text primary key,
     root jsonb not null,
     rev bigint not null default 0,
     task_counter bigint not null default 0,
     created_by uuid references users on delete set null,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   );
   create table records (
     workspace_id text not null references workspaces on delete cascade,
     collection text not null,
     id text not null,
     value jsonb not null,
     primary key (workspace_id, collection, id)
   );
   create index records_people on records (lower(value->>'email')) where collection = 'users';
   create table changes (
     workspace_id text not null references workspaces on delete cascade,
     rev bigint not null,
     user_id uuid references users on delete set null,
     patches jsonb not null,
     created_at timestamptz not null default now(),
     primary key (workspace_id, rev)
   );
   create table user_settings (
     user_id uuid not null references users on delete cascade,
     key text not null,
     value jsonb not null,
     primary key (user_id, key)
   );
   create table plugin_data (
     user_id uuid not null references users on delete cascade,
     plugin_id text not null,
     key text not null,
     value jsonb not null,
     primary key (user_id, plugin_id, key)
   );`,
  // files (ADR-011): no reference to `workspaces` – the files of a deleted one still have to leave the storage
  `create table files (
     id uuid primary key,
     workspace_id text not null,
     name text not null,
     type text not null,
     size bigint not null,
     created_by uuid references users on delete set null,
     created_at timestamptz not null default now(),
     unused_since timestamptz
   );
   create index files_workspace on files (workspace_id);`,
];

export function connect(url: string): Db {
  return new Pool({ connectionString: url, max: 10 });
}

/** Brings the schema up to date (in one transaction, so two servers starting at once do not both run a step). */
export async function migrate(db: Db): Promise<void> {
  await tx(db, async (c) => {
    await c.query('create table if not exists schema_version (version int not null)');
    await c.query('lock table schema_version in exclusive mode');
    const { rows } = await c.query<{ version: number }>('select version from schema_version');
    const done = rows[0]?.version ?? 0;
    for (const step of STEPS.slice(done)) {
      await c.query(step);
    }
    if (!rows.length) {
      await c.query('insert into schema_version values ($1)', [STEPS.length]);
    } else if (done < STEPS.length) {
      await c.query('update schema_version set version = $1', [STEPS.length]);
    }
  });
}

/** Runs `fn` in a transaction: committed when it returns, rolled back when it throws. */
export async function tx<T>(db: Db, fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('begin');
    const result = await fn(c);
    await c.query('commit');
    return result;
  } catch (error) {
    await c.query('rollback');
    throw error;
  } finally {
    c.release();
  }
}
