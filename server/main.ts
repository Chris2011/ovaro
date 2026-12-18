/**
 * The Ovaro server (ADR-010): the app, its sign-in and its data in one process – plain Node 22 with PostgreSQL
 * (`pg`) and `jose` for the sign-in tokens. `npm run server` (port 8787); in production it also serves the built app
 * (OVARO_STATIC, default `dist/`). Environment: see docs/wiki/server.md.
 *
 *   /auth/…                                       sign-in (auth.ts)
 *   GET    /api/me                                the signed-in account
 *   GET    /api/settings  PUT /api/settings/:key  the account's settings
 *   GET    /api/plugin-data/:plugin               a plugin's stored values (per account)
 *   PUT    /api/plugin-data/:plugin/:key          DELETE the same
 *   GET    /api/workspaces                        the account's workspaces    POST: a new one { doc }
 *   GET    /api/workspaces/:id                    the document, its revision and my role    DELETE: the workspace
 *   POST   /api/workspaces/:id/changes            send patches → accepted / refused / amended
 *   GET    /api/workspaces/:id/events?since=      live changes (Server-Sent Events), missed ones first
 *   POST   /api/workspaces/:id/files              a file to attach (files.ts)
 *   GET    /api/workspaces/:id/files/:file        that file (`?download` saves it)
 *   POST   /api/relay                             calls a ticket service for the app { url, method, headers, body }
 *   POST   /hooks/:key                            a webhook of GitHub, GitLab, Bitbucket or Jira: tells the devices
 *   GET    /api/hooks/:key/events                 that webhook's signals (Server-Sent Events)
 *
 * Changing requests to /api need the header `X-Ovaro: 1` – a page of another site cannot send it without asking first
 * (CORS), so the session cookie alone does not let it change anything.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { accountOf, devUser, handleAuth, providersFromEnv, type AuthConfig } from './auth.ts';
import { connect, migrate, type Db } from './db.ts';
import { adoptFiles, adoptPatches, deleteUnusedFiles, maxFileMb, moveFilesOut, receiveFile, sendFile } from './files.ts';
import { relayAllowed } from './relay.ts';
import { storageFromEnv } from './storage.ts';
import {
  canOpen,
  changesSince,
  changeWorkspace,
  createWorkspace,
  deleteWorkspace,
  HttpError,
  listWorkspaces,
  loadWorkspace,
  type Account,
} from './workspaces.ts';
import type { Patch } from './workspaceDoc.ts';

const PORT = Number(process.env.OVARO_PORT ?? 8787);
const STATIC = resolve(process.env.OVARO_STATIC ?? 'dist');
const MAX_BODY = 20 * 1024 * 1024;
const RELAY_HOSTS = (process.env.OVARO_RELAY_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);
if (!process.env.DATABASE_URL) {
  console.error('  DATABASE_URL is missing, e.g. postgres://ovaro:secret@localhost:5432/ovaro');
  process.exit(1);
}
const db: Db = connect(process.env.DATABASE_URL);
const storage = storageFromEnv(process.env);
const config: AuthConfig = {
  publicUrl: (process.env.OVARO_PUBLIC_URL ?? `http://localhost:${PORT}`).replace(/\/+$/, ''),
  providers: providersFromEnv(process.env),
  allowed: (process.env.OVARO_ALLOWED_EMAILS ?? '').split(',').filter((e) => e.trim()),
  devLogin: process.env.OVARO_DEV_LOGIN === '1',
  devUser: devUser(process.env),
  secret: process.env.OVARO_SECRET ?? randomBytes(32).toString('base64url'),
};
if (config.devLogin) {
  console.warn('  OVARO_DEV_LOGIN=1: anyone can sign in with any e-mail address – development and tests only.');
}
if (!config.providers.length && !config.devLogin) {
  console.warn('  No sign-in is set up: set OVARO_GOOGLE_CLIENT_ID and OVARO_GOOGLE_CLIENT_SECRET (or OVARO_OIDC_*).');
}

/** Open live connections per workspace: the device's connection id and its response stream. */
const listeners = new Map<string, Map<string, ServerResponse>>();
/** Devices waiting for a webhook, by its key. */
const hookListeners = new Map<string, Set<ServerResponse>>();

/** Opens a Server-Sent Events stream and pings it, so proxies keep it open; `onClose` when the device leaves. */
function openStream(req: IncomingMessage, res: ServerResponse, onClose: () => void): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    // nginx-style proxies (Coolify, Traefik) must not hold the stream back
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(ping);
    onClose();
  });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) {
      throw new HttpError(413, 'too large');
    }
    chunks.push(chunk as Buffer);
  }
  return chunks.length ? (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>) : {};
}

/** Forwards one call to a ticket service and sends its answer back as it is (status, body, type, paging). */
async function relay(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const deny = (status: number, reason: string) => {
    res.setHeader('X-Ovaro-Relay-Error', reason);
    send(res, status, { error: reason });
  };
  const p = await readBody(req);
  const target = String(p.url ?? '');
  const method = String(p.method ?? 'GET').toUpperCase();
  if (!relayAllowed(target, RELAY_HOSTS) || !['GET', 'POST', 'PUT', 'PATCH'].includes(method)) {
    return deny(403, 'host');
  }
  const given = (p.headers ?? {}) as Record<string, string>;
  const headers = Object.fromEntries(
    Object.entries(given).filter(([k]) => ['authorization', 'accept', 'content-type'].includes(k.toLowerCase())),
  );
  // no redirects: a relayed call must not end up on a host the check above did not see
  const answer = await fetch(target, {
    method,
    headers,
    body: typeof p.body === 'string' && method !== 'GET' ? p.body : undefined,
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
  });
  const out: Record<string, string> = {
    'Content-Type': answer.headers.get('Content-Type') ?? 'application/json',
    'Cache-Control': 'no-store',
  };
  const link = answer.headers.get('Link');
  if (link) {
    out.Link = link;
  }
  res.writeHead(answer.status, out);
  res.end(Buffer.from(await answer.arrayBuffer()));
}

const validKey = (key: string) => /^[\w-]{32,128}$/.test(key);

/** A webhook: anyone who knows the key may signal (the key is the secret). The content is not needed. */
function hookSignal(req: IncomingMessage, res: ServerResponse, key: string): void {
  req.resume();
  for (const stream of hookListeners.get(key) ?? []) {
    stream.write('data: {}\n\n');
  }
  send(res, 202, { ok: true });
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

/**
 * Headers of the app's pages. Plugins installed by the user load from blob: URLs; the AI assistant, connectors and
 * webhooks call the addresses the user sets up (https, and http for a model on this computer). The only foreign page
 * shown in a frame is a Miro board (plugin `miro`).
 */
const SECURITY = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' blob:; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; media-src 'self' blob: https:; connect-src 'self' https: http: ws: wss:; frame-src https://miro.com; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

/** The built app: its files, and index.html for every other path (the app's own routes). */
function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string): void {
  const file = normalize(join(STATIC, decodeURIComponent(pathname)));
  const inside = file.startsWith(STATIC) && existsSync(file) && statSync(file).isFile();
  const path = inside ? file : join(STATIC, 'index.html');
  if (!existsSync(path)) {
    return send(res, 404, { error: 'not found' });
  }
  const immutable = inside && pathname.startsWith('/assets/');
  res.writeHead(200, {
    'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    ...SECURITY,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(path).pipe(res);
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL, parts: string[]): Promise<void> {
  if (parts[1] === 'health') {
    await db.query('select 1');
    return send(res, 200, { ok: true });
  }
  if (req.method !== 'GET' && req.headers['x-ovaro'] !== '1') {
    return send(res, 403, { error: 'the header X-Ovaro: 1 is missing' });
  }
  const account: Account | undefined = await accountOf(db, req);
  if (!account) {
    return send(res, 401, { error: 'not signed in' });
  }
  const [, area, id, sub] = parts;
  if (area === 'me' && req.method === 'GET') {
    return send(res, 200, { ...account, maxFileMb: maxFileMb() });
  }
  if (area === 'settings') {
    if (req.method === 'GET' && !id) {
      const { rows } = await db.query<{ key: string; value: unknown }>('select key, value from user_settings where user_id = $1', [
        account.id,
      ]);
      return send(res, 200, Object.fromEntries(rows.map((r) => [r.key, r.value])));
    }
    if (req.method === 'PUT' && id) {
      const { value } = await readBody(req);
      await db.query(
        `insert into user_settings (user_id, key, value) values ($1, $2, $3)
         on conflict (user_id, key) do update set value = excluded.value`,
        [account.id, id, JSON.stringify(value ?? null)],
      );
      return send(res, 200, { ok: true });
    }
  }
  if (area === 'plugin-data' && id) {
    if (req.method === 'GET' && !sub) {
      const { rows } = await db.query<{ key: string; value: unknown }>(
        'select key, value from plugin_data where user_id = $1 and plugin_id = $2',
        [account.id, id],
      );
      return send(res, 200, Object.fromEntries(rows.map((r) => [r.key, r.value])));
    }
    if (req.method === 'PUT' && sub) {
      const { value } = await readBody(req);
      await db.query(
        `insert into plugin_data (user_id, plugin_id, key, value) values ($1, $2, $3, $4)
         on conflict (user_id, plugin_id, key) do update set value = excluded.value`,
        [account.id, id, sub, JSON.stringify(value ?? null)],
      );
      return send(res, 200, { ok: true });
    }
    if (req.method === 'DELETE' && sub) {
      await db.query('delete from plugin_data where user_id = $1 and plugin_id = $2 and key = $3', [account.id, id, sub]);
      return send(res, 200, { ok: true });
    }
  }
  if (area === 'workspaces') {
    if (!id) {
      if (req.method === 'GET') {
        return send(res, 200, await listWorkspaces(db, account));
      }
      if (req.method === 'POST') {
        const doc = (await readBody(req)).doc;
        if (!doc || typeof doc !== 'object') {
          return send(res, 400, { error: 'a workspace document is needed' });
        }
        // a backup brings its files along
        await adoptFiles(db, storage, account, String((doc as { id?: unknown }).id), (doc as { attachments?: unknown }).attachments);
        const made = await createWorkspace(db, account, doc as Record<string, unknown>);
        return send(res, 201, made);
      }
    } else if (!sub) {
      if (req.method === 'GET') {
        return send(res, 200, await loadWorkspace(db, account, id));
      }
      if (req.method === 'DELETE') {
        await deleteWorkspace(db, account, id);
        return send(res, 200, { ok: true });
      }
    } else if (sub === 'changes' && req.method === 'POST') {
      const patches = (await readBody(req)).patches as Patch[] | undefined;
      if (!Array.isArray(patches)) {
        return send(res, 400, { error: 'patches needed' });
      }
      const files = await adoptPatches(db, storage, account, id, patches);
      const result = await changeWorkspace(db, account, id, patches);
      if (result.accepted.length) {
        const from = req.headers['x-ovaro-connection'];
        for (const [connection, stream] of listeners.get(id) ?? []) {
          if (connection !== from) {
            stream.write(`data: ${JSON.stringify({ rev: result.rev, patches: result.accepted })}\n\n`);
          }
        }
      }
      return send(res, 200, { rev: result.rev, refused: result.refused, amended: [...result.amended, ...files] });
    } else if (sub === 'files' && req.method === 'POST' && !parts[4]) {
      return send(res, 201, await receiveFile(db, storage, account, id, req));
    } else if (sub === 'files' && req.method === 'GET' && parts[4]) {
      return sendFile(db, storage, account, id, parts[4], req, res, url.searchParams.has('download'));
    } else if (sub === 'events' && req.method === 'GET') {
      if (!(await canOpen(db, account, id))) {
        return send(res, 404, { error: 'unknown workspace' });
      }
      const connection = url.searchParams.get('connection') || randomUUID();
      const list = listeners.get(id) ?? new Map<string, ServerResponse>();
      openStream(req, res, () => list.delete(connection));
      const since = Number(url.searchParams.get('since') ?? 0);
      const missed = await changesSince(db, id, since);
      if (missed === undefined) {
        res.write(`event: reload\ndata: {}\n\n`);
      } else {
        for (const c of missed) {
          res.write(`data: ${JSON.stringify(c)}\n\n`);
        }
      }
      listeners.set(id, list.set(connection, res));
      return;
    }
  }
  if (area === 'relay' && req.method === 'POST') {
    return relay(req, res);
  }
  if (area === 'hooks' && id && sub === 'events' && req.method === 'GET' && validKey(id)) {
    const list = hookListeners.get(id) ?? new Set<ServerResponse>();
    hookListeners.set(id, list.add(res));
    return openStream(req, res, () => {
      list.delete(res);
      if (!list.size) {
        hookListeners.delete(id);
      }
    });
  }
  return send(res, 404, { error: 'not found' });
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://local');
  // ids and keys in the path arrive encoded (`external%3Agoals`)
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (await handleAuth(db, config, req, res, url)) {
    return;
  }
  if (parts[0] === 'api') {
    return api(req, res, url, parts);
  }
  if (parts[0] === 'hooks' && parts[1] && parts.length === 2 && req.method === 'POST' && validKey(parts[1])) {
    return hookSignal(req, res, parts[1]);
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    return serveStatic(req, res, url.pathname);
  }
  return send(res, 404, { error: 'not found' });
}

await migrate(db);
console.log(`  Files: ${storage.name}`);
const moved = await moveFilesOut(db, storage);
if (moved) {
  console.log(`  ${moved} files moved from the database to the file storage`);
}
const cleanUp = () =>
  void deleteUnusedFiles(db, storage).catch((error: unknown) => console.error('[ovaro] cleaning up files failed', error));
setTimeout(cleanUp, 60_000).unref();
setInterval(cleanUp, 24 * 3600_000).unref();
// a large file may take its time to arrive
createServer({ requestTimeout: 3600_000 }, (req, res) => {
  handle(req, res).catch((error: unknown) => {
    const aborted = req.destroyed || (error as { code?: string }).code === 'ECONNRESET' || (error as Error).message === 'aborted';
    const status =
      error instanceof HttpError ? error.status : error instanceof SyntaxError || error instanceof URIError ? 400 : aborted ? 499 : 500;
    if (status === 500) {
      console.error('[ovaro] request failed', req.method, req.url, error);
    }
    if (!res.headersSent) {
      if (!req.complete) {
        res.setHeader('Connection', 'close');
      }
      send(res, status, { error: status === 500 ? 'server error' : (error as Error).message });
    }
  });
}).listen(PORT, process.env.OVARO_HOST, () => console.log(`  Ovaro server on http://localhost:${PORT} (app from ${STATIC})`));
