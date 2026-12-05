/**
 * Ovaro's sync server (ADR-007): plain Node 22, no dependencies. Run it with `npm run sync-server` (port 8787, data in
 * `server-data/`; set OVARO_PORT / OVARO_DATA to change). Put it behind HTTPS when other machines reach it.
 *
 *   POST /workspaces                  admin token   upload a workspace → its id and one invite token per person
 *   GET  /workspaces/:id              member token  the document (as that person) and its revision
 *   POST /workspaces/:id/changes      member token  send patches → accepted / refused (with the server's value)
 *   GET  /workspaces/:id/events       ?token&since  live changes (Server-Sent Events), missed ones first
 *   POST /workspaces/:id/invites      admin member  a new token for a person { userId, role }
 *   POST /relay                       any token     calls a ticket service for the app { url, method, headers, body }
 *   POST /hooks/:key                  none          a webhook of GitHub, GitLab, Bitbucket or Jira: tells the devices
 *   GET  /hooks/:key/events           ?token        that webhook's signals (Server-Sent Events)
 *
 * The relay (ADR-008) is for services that refuse calls from web pages (Jira Cloud). It only reaches https hosts under
 * .atlassian.net and those in OVARO_RELAY_HOSTS (comma-separated), so it is no open proxy.
 *
 * Webhooks (ADR-008): the app makes up a long random key per project and the service calls /hooks/<key> when an issue
 * changes. The server keeps nothing and passes on no content – only "something changed", then the device syncs.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import {
  applyChange,
  changesSince,
  createRoom,
  docFor,
  hash,
  invite,
  memberOf,
  newToken,
  type Patch,
  type Role,
  type Room,
} from './rooms.ts';
import { relayAllowed } from './relay.ts';

const PORT = Number(process.env.OVARO_PORT ?? 8787);
const DATA = process.env.OVARO_DATA ?? join(process.cwd(), 'server-data');
const MAX_BODY = 20 * 1024 * 1024;
const RELAY_HOSTS = (process.env.OVARO_RELAY_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

mkdirSync(DATA, { recursive: true });
const configFile = join(DATA, 'config.json');
let adminHash: string;
try {
  adminHash = (JSON.parse(readFileSync(configFile, 'utf8')) as { adminHash: string }).adminHash;
} catch {
  const token = newToken();
  adminHash = hash(token);
  writeFileSync(configFile, JSON.stringify({ adminHash }));
  console.log(`\n  Ovaro sync server – admin token (shown once, keep it safe):\n\n    ${token}\n`);
}

const rooms = new Map<string, Room>();
for (const file of readdirSync(DATA).filter((f) => f.startsWith('ws-') && f.endsWith('.json'))) {
  const room = JSON.parse(readFileSync(join(DATA, file), 'utf8')) as Room;
  rooms.set(room.id, room);
}
/** Writes a room safely (temporary file, then rename), at most twice a second. */
const dirty = new Set<string>();
setInterval(() => {
  for (const id of dirty) {
    const room = rooms.get(id);
    if (room) {
      const file = join(DATA, `ws-${id}.json`);
      writeFileSync(`${file}.tmp`, JSON.stringify(room));
      renameSync(`${file}.tmp`, file);
    }
  }
  dirty.clear();
}, 500).unref();

/** Open live connections per room: the device's connection id and its response stream. */
const listeners = new Map<string, Map<string, ServerResponse>>();
/** Devices waiting for a webhook, by its key. */
const hookListeners = new Map<string, Set<ServerResponse>>();

/** Opens a Server-Sent Events stream and pings it, so proxies keep it open; `onClose` when the device leaves. */
function openStream(req: IncomingMessage, res: ServerResponse, onClose: () => void): void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  // sends the headers now, so the device knows it is connected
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

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) {
      throw new Error('too large');
    }
    chunks.push(chunk as Buffer);
  }
  return chunks.length ? (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>) : {};
}

/** Any member of any workspace on this server, or the admin. */
const knownToken = (token: string | undefined) =>
  !!token && (hash(token) === adminHash || [...rooms.values()].some((room) => memberOf(room, token)));

/** Forwards one call to a ticket service and sends its answer back as it is (status, body, type, paging). */
async function relay(req: IncomingMessage, res: ServerResponse, token: string | undefined): Promise<void> {
  const deny = (status: number, reason: string) => {
    res.setHeader('X-Ovaro-Relay-Error', reason);
    send(res, status, { error: reason });
  };
  if (!knownToken(token)) {
    return deny(401, 'token');
  }
  const p = await body(req);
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

/** A webhook: anyone who knows the key may signal (the key is the secret), only a known token may listen. */
function hook(req: IncomingMessage, res: ServerResponse, key: string, events: boolean, token: string | undefined): void {
  if (!/^[\w-]{32,128}$/.test(key)) {
    return send(res, 404, { error: 'not found' });
  }
  if (req.method === 'POST' && !events) {
    // the content is not needed: the device asks the service itself
    req.resume();
    for (const stream of hookListeners.get(key) ?? []) {
      stream.write('data: {}\n\n');
    }
    return send(res, 202, { ok: true });
  }
  if (req.method === 'GET' && events) {
    if (!knownToken(token)) {
      return send(res, 401, { error: 'unknown token' });
    }
    const list = hookListeners.get(key) ?? new Set<ServerResponse>();
    hookListeners.set(key, list.add(res));
    return openStream(req, res, () => {
      list.delete(res);
      if (!list.size) {
        hookListeners.delete(key);
      }
    });
  }
  return send(res, 404, { error: 'not found' });
}

const tokenOf = (req: IncomingMessage, url: URL) =>
  req.headers.authorization?.replace(/^Bearer\s+/i, '') || url.searchParams.get('token') || undefined;

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // the app runs on another origin (or as a desktop app): any origin may call, the token decides
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Ovaro-Connection');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'Link, X-Ovaro-Relay-Error');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }
  const url = new URL(req.url ?? '/', 'http://local');
  const parts = url.pathname.split('/').filter(Boolean);
  const token = tokenOf(req, url);

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { ok: true, rooms: rooms.size });
  }
  if (req.method === 'POST' && url.pathname === '/relay') {
    return relay(req, res, token);
  }
  if (parts[0] === 'hooks' && parts[1] && parts.length <= 3) {
    return hook(req, res, parts[1], parts[2] === 'events', token);
  }
  if (req.method === 'POST' && url.pathname === '/workspaces') {
    if (!token || hash(token) !== adminHash) {
      return send(res, 401, { error: 'admin token needed' });
    }
    const doc = (await body(req)).doc as Record<string, unknown> | undefined;
    if (!doc || typeof doc !== 'object' || typeof doc.users !== 'object') {
      return send(res, 400, { error: 'a workspace document is needed' });
    }
    const id = randomUUID();
    const { room, invites } = createRoom(id, doc);
    rooms.set(id, room);
    dirty.add(id);
    return send(res, 201, { workspaceId: id, rev: room.rev, invites });
  }
  if (parts[0] !== 'workspaces' || !parts[1]) {
    return send(res, 404, { error: 'not found' });
  }
  const room = rooms.get(parts[1]);
  const member = room && memberOf(room, token);
  if (!room || !member) {
    return send(res, room ? 401 : 404, { error: room ? 'unknown token' : 'unknown workspace' });
  }

  if (req.method === 'GET' && parts.length === 2) {
    return send(res, 200, { doc: docFor(room, member.userId), rev: room.rev, role: member.role });
  }
  if (req.method === 'POST' && parts[2] === 'changes') {
    if (member.role === 'guest') {
      return send(res, 403, { error: 'guests read only' });
    }
    const patches = (await body(req)).patches as Patch[] | undefined;
    if (!Array.isArray(patches)) {
      return send(res, 400, { error: 'patches needed' });
    }
    const result = applyChange(room, patches);
    if (result.accepted.length) {
      dirty.add(room.id);
      const from = req.headers['x-ovaro-connection'];
      for (const [connection, stream] of listeners.get(room.id) ?? []) {
        if (connection !== from) {
          stream.write(`data: ${JSON.stringify({ rev: result.rev, patches: result.accepted })}\n\n`);
        }
      }
    }
    return send(res, 200, result);
  }
  if (req.method === 'POST' && parts[2] === 'invites') {
    if (member.role !== 'admin') {
      return send(res, 403, { error: 'admins only' });
    }
    const p = await body(req);
    const role = (['admin', 'member', 'guest'].includes(String(p.role)) ? p.role : 'member') as Role;
    const userId = String(p.userId ?? '');
    if (!userId || !(room.doc.users as Record<string, unknown>)[userId]) {
      return send(res, 400, { error: 'unknown person' });
    }
    const t = invite(room, userId, role);
    dirty.add(room.id);
    return send(res, 201, { token: t });
  }
  if (req.method === 'GET' && parts[2] === 'events') {
    const connection = url.searchParams.get('connection') || randomUUID();
    const list = listeners.get(room.id) ?? new Map<string, ServerResponse>();
    openStream(req, res, () => list.delete(connection));
    const since = Number(url.searchParams.get('since') ?? room.rev);
    const missed = changesSince(room, since);
    if (missed === undefined) {
      res.write(`event: reload\ndata: ${JSON.stringify({ rev: room.rev })}\n\n`);
    } else {
      for (const c of missed) {
        res.write(`data: ${JSON.stringify(c)}\n\n`);
      }
    }
    listeners.set(room.id, list.set(connection, res));
    return;
  }
  return send(res, 404, { error: 'not found' });
}

createServer((req, res) => {
  handle(req, res).catch((error: unknown) => {
    if (!res.headersSent) {
      send(res, 400, { error: error instanceof Error ? error.message : 'bad request' });
    }
  });
}).listen(PORT, () => console.log(`  Ovaro sync server on http://localhost:${PORT} (data in ${DATA})`));
