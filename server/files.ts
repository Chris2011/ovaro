/**
 * Files attached to the work (ADR-011): the bytes lie in the file storage (storage.ts), `files` in the database says
 * what each is, and the workspace document holds only its address, `/api/workspaces/<workspace>/files/<id>`. Whoever may
 * open the workspace may read its files. A file nothing points at any more goes after a week – so undo still finds it.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Db } from './db.ts';
import type { Storage } from './storage.ts';
import { canOpen, HttpError, memberOf, type Account } from './workspaces.ts';
import { isObject, type Patch } from './workspaceDoc.ts';

/** The largest file people may attach, in MB. */
export const maxFileMb = (env: NodeJS.ProcessEnv = process.env): number => Number(env.OVARO_MAX_FILE_MB) || 1024;

const address = (workspaceId: string, id: string) => `/api/workspaces/${workspaceId}/files/${id}`;
const ADDRESS = /^\/api\/workspaces\/([\w-]+)\/files\/([\w-]{36})$/;

const cleanType = (type: string | undefined) =>
  type && /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type.toLowerCase() : 'application/octet-stream';

async function store(
  db: Db,
  storage: Storage,
  account: Account | undefined,
  file: { workspaceId: string; name: string; type: string; size: number; body: Readable },
): Promise<string> {
  const id = randomUUID();
  await storage.put(id, file.body, file.size);
  await db.query('insert into files (id, workspace_id, name, type, size, created_by) values ($1, $2, $3, $4, $5, $6)', [
    id,
    file.workspaceId,
    file.name.slice(0, 250) || 'file',
    file.type,
    file.size,
    account?.id ?? null,
  ]);
  return address(file.workspaceId, id);
}

/** Takes in the body of a request as a file of the workspace; its name comes in the header X-Ovaro-Name (URI-encoded). */
export async function receiveFile(db: Db, storage: Storage, account: Account, workspaceId: string, req: IncomingMessage) {
  const member = await memberOf(db, workspaceId, account.email);
  if (!member) {
    throw new HttpError(404, 'unknown workspace');
  }
  if (member.role === 'guest') {
    throw new HttpError(403, 'guests read only');
  }
  const size = Number(req.headers['content-length']);
  if (!Number.isInteger(size) || size <= 0) {
    throw new HttpError(411, 'a file with its length is needed');
  }
  if (size > maxFileMb() * 1024 * 1024) {
    throw new HttpError(413, `files may be up to ${maxFileMb()} MB`);
  }
  const type = cleanType(req.headers['content-type']);
  const name = decodeURIComponent(String(req.headers['x-ovaro-name'] ?? ''));
  return { url: await store(db, storage, account, { workspaceId, name, type, size, body: req }), type, size };
}

/** Types a browser may show on its own; everything else (HTML, SVG …) is only downloaded, so no file runs as a page. */
const SHOWN = /^(image\/(png|jpeg|gif|webp|avif|bmp)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf|text\/plain)$/;

/** Sends a file, or the part of it the browser asks for (videos jump around in it). */
export async function sendFile(
  db: Db,
  storage: Storage,
  account: Account,
  workspaceId: string,
  id: string,
  req: IncomingMessage,
  res: ServerResponse,
  download: boolean,
): Promise<void> {
  const found =
    /^[\w-]{36}$/.test(id) && (await canOpen(db, account, workspaceId))
      ? await db.query<{ name: string; type: string; size: string }>(
          'select name, type, size from files where id = $1 and workspace_id = $2',
          [id, workspaceId],
        )
      : undefined;
  const file = found?.rows[0];
  if (!file) {
    throw new HttpError(404, 'unknown file');
  }
  const size = Number(file.size);
  const asked = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let range: { start: number; end: number } | undefined;
  if (asked && (asked[1] || asked[2])) {
    // "-500" are the last 500 bytes
    const start = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
    const end = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1;
    if (start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
      return;
    }
    range = { start, end };
  }
  const body = await storage.get(id, range).catch((error: unknown) => {
    console.error('[ovaro] a file is missing in the file storage', id, error);
    throw new HttpError(404, 'the file is gone');
  });
  const shown = SHOWN.test(file.type) && !download;
  res.writeHead(range ? 206 : 200, {
    'Content-Type': file.type === 'text/plain' ? 'text/plain; charset=utf-8' : file.type,
    'Content-Length': range ? range.end - range.start + 1 : size,
    'Content-Disposition': `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
    'Accept-Ranges': 'bytes',
    ...(range ? { 'Content-Range': `bytes ${range.start}-${range.end}/${size}` } : {}),
    // an address always means the same bytes
    'Cache-Control': 'private, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    // the browser's PDF viewer does not work in a sandbox
    'Content-Security-Policy': file.type === 'application/pdf' ? "default-src 'none'; object-src 'self'" : "default-src 'none'; sandbox",
  });
  // the reader going away (closing a video) is no error
  await pipeline(body, res).catch(() => res.destroy());
}

/** The bytes of a `data:` address. */
function decode(url: string): { type: string; bytes: Buffer } | undefined {
  const m = /^data:([^;,]*)((?:;[^;,]*)*),/.exec(url);
  if (!m) {
    return undefined;
  }
  const rest = url.slice(m[0].length);
  return { type: cleanType(m[1]), bytes: m[2]!.includes(';base64') ? Buffer.from(rest, 'base64') : Buffer.from(decodeURIComponent(rest)) };
}

/**
 * The address under which the workspace keeps what `url` holds: a file written out in the address (`data:`) and a file
 * of another workspace the account may open become files of this one. Undefined: the address stays as it is.
 */
async function ownAddress(
  db: Db,
  storage: Storage,
  account: Account | undefined,
  workspaceId: string,
  url: unknown,
  name: unknown,
): Promise<string | undefined> {
  if (typeof url !== 'string') {
    return undefined;
  }
  const inline = url.startsWith('data:') ? decode(url) : undefined;
  if (inline) {
    return store(db, storage, account, {
      workspaceId,
      name: String(name ?? 'file'),
      type: inline.type,
      size: inline.bytes.length,
      body: Readable.from([inline.bytes]),
    });
  }
  const [, from, id] = ADDRESS.exec(url) ?? [];
  if (!from || !id || from === workspaceId || !account || !(await canOpen(db, account, from))) {
    return undefined;
  }
  const { rows } = await db.query<{ name: string; type: string; size: string }>(
    'select name, type, size from files where id = $1 and workspace_id = $2',
    [id, from],
  );
  const file = rows[0];
  return file && store(db, storage, account, { workspaceId, ...file, size: Number(file.size), body: await storage.get(id) });
}

/** Makes every file in these attachments (id → attachment) one of this workspace; returns the new addresses by id. */
export async function adoptFiles(
  db: Db,
  storage: Storage,
  account: Account | undefined,
  workspaceId: string,
  attachments: unknown,
): Promise<Record<string, string>> {
  const changed: Record<string, string> = {};
  for (const [id, attachment] of Object.entries(isObject(attachments) ? attachments : {})) {
    const own = isObject(attachment) ? await ownAddress(db, storage, account, workspaceId, attachment.url, attachment.name) : undefined;
    if (own) {
      (attachment as Record<string, unknown>).url = own;
      changed[id] = own;
    }
  }
  return changed;
}

/** The same for a change a device sends: rewrites its patches and says what the device has to learn. */
export async function adoptPatches(db: Db, storage: Storage, account: Account, workspaceId: string, patches: Patch[]) {
  const amended: { path: string[]; value: unknown }[] = [];
  const about = patches.filter((p) => Array.isArray(p.path) && p.path[0] === 'attachments');
  const member = about.length ? await memberOf(db, workspaceId, account.email) : undefined;
  if (!member || member.role === 'guest') {
    return amended; // the change itself is refused
  }
  for (const p of about) {
    const [, id, field] = p.path;
    if (field === 'url' && p.path.length === 3) {
      const own = await ownAddress(db, storage, account, workspaceId, p.after, undefined);
      if (own) {
        p.after = own;
        amended.push({ path: [...p.path], value: own });
      }
    } else if (!field) {
      const changed = await adoptFiles(db, storage, account, workspaceId, id ? { [id]: p.after } : p.after);
      amended.push(...Object.entries(changed).map(([key, value]) => ({ path: ['attachments', key, 'url'], value })));
    }
  }
  return amended;
}

/** At the start: files written out in the database (before 0.9.0) move to the storage. */
export async function moveFilesOut(db: Db, storage: Storage): Promise<number> {
  const { rows } = await db.query<{ workspace_id: string; id: string }>(
    `select workspace_id, id from records where collection = 'attachments' and value->>'url' like 'data:%'`,
  );
  let count = 0;
  for (const row of rows) {
    const key = [row.workspace_id, row.id];
    const found = await db.query<{ value: Record<string, unknown> }>(
      `select value from records where workspace_id = $1 and collection = 'attachments' and id = $2`,
      key,
    );
    const changed = await adoptFiles(db, storage, undefined, row.workspace_id, { [row.id]: found.rows[0]?.value }).catch(
      (error: unknown) => {
        console.error('[ovaro] a file could not be moved to the file storage (tried again at the next start)', error);
        return {} as Record<string, string>;
      },
    );
    if (changed[row.id]) {
      count++;
      await db.query(
        `update records set value = jsonb_set(value, '{url}', to_jsonb($3::text))
          where workspace_id = $1 and collection = 'attachments' and id = $2`,
        [...key, changed[row.id]],
      );
    }
  }
  // the log of changes repeats them: devices that were away load the whole workspace instead
  if (count) {
    await db.query(
      `delete from changes c using (
       select workspace_id, max(rev) as rev from changes where patches::text like '%"data:%;base64,%' group by workspace_id
     ) old where c.workspace_id = old.workspace_id and c.rev <= old.rev`,
    );
  }
  return count;
}

/**
 * Deletes the files nothing has pointed at for a week: the attachment is gone, or the task it was on, or the workspace.
 * shortcut: looks for each file's id in every record of its workspace, fine once a day; keep a table of references when
 * workspaces reach many thousands of files.
 */
export async function deleteUnusedFiles(db: Db, storage: Storage): Promise<number> {
  await db.query(
    `update files f set unused_since = case when used.id is null then coalesce(f.unused_since, now()) end
       from (select f.id as file, min(r.id) as id
               from files f
               left join records r on r.workspace_id = f.workspace_id and position(f.id::text in r.value::text) > 0
                and not (r.collection = 'attachments' and r.value->'target'->>'type' = 'task' and not exists (
                  select 1 from records t
                   where t.workspace_id = r.workspace_id and t.collection = 'tasks' and t.id = r.value->'target'->>'id'))
              group by f.id) used
      where used.file = f.id`,
  );
  const { rows } = await db.query<{ id: string }>(`select id from files where unused_since < now() - interval '7 days'`);
  for (const { id } of rows) {
    await storage.remove(id);
    await db.query('delete from files where id = $1', [id]);
  }
  return rows.length;
}
